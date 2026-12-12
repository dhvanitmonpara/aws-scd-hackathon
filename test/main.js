
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

const EARTH_RADIUS_KM = 6371;

function getDistance(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return (
    EARTH_RADIUS_KM *
    2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}

async function findNearbyClinics(latitude, longitude) {
  const radius = 2000; // meters

  const query = `
    [out:json][timeout:25];

    (
      nwr["amenity"~"^(clinic|doctors)$"]
        (around:${radius},${latitude},${longitude});

      nwr["healthcare"~"^(clinic|doctor)$"]
        (around:${radius},${latitude},${longitude});
    );

    out center tags;
  `;

  try {
    const response = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      throw new Error(`Overpass API error: ${response.status}`);
    }

    const data = await response.json();

    const clinics = data.elements
      .map((element) => {
        const tags = element.tags || {};

        const lat = element.lat ?? element.center?.lat;
        const lon = element.lon ?? element.center?.lon;

        const phone =
          tags.phone ||
          tags["contact:phone"] ||
          tags.mobile ||
          tags["contact:mobile"];

        if (!phone || lat == null || lon == null) {
          return null;
        }

        const distance = getDistance(
          latitude,
          longitude,
          lat,
          lon
        );

        return {
          id: `${element.type}/${element.id}`,
          name: tags.name || "Unnamed clinic",
          phone,
          distanceKm: Number(distance.toFixed(2)),
          address: [
            tags["addr:street"],
            tags["addr:suburb"],
            tags["addr:city"],
            tags["addr:postcode"],
          ]
            .filter(Boolean)
            .join(", ") || "Address unavailable",
          latitude: lat,
          longitude: lon,
          website: tags.website || null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return clinics;
  } catch (error) {
    console.error("Clinic search failed:", error.message);
    throw error;
  }
}

// Example usage
const latitude = Number(process.argv[2]);
const longitude = Number(process.argv[3]);

if (
  !Number.isFinite(latitude) ||
  !Number.isFinite(longitude) ||
  Math.abs(latitude) > 90 ||
  Math.abs(longitude) > 180
) {
  console.error("Usage: node clinics.js <latitude> <longitude>");
  process.exit(1);
}

findNearbyClinics(latitude, longitude)
  .then((clinics) => {
    console.log(
      `\nFound ${clinics.length} clinics with phone numbers:\n`
    );

    console.table(clinics);
    console.log(JSON.stringify(clinics, null, 2));
  })
  .catch(() => process.exitCode = 1);
