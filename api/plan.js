export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST allowed' });
  }

  const { origin, destination, days, budget, people, mode, vibe, vehicle, mileage, fuelType, tweak } = req.body || {};

  if (!destination || !days || !budget) {
    return res.status(400).json({ error: 'Destination, days, and budget are required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server missing GEMINI_API_KEY' });
  }

  const isRoadTrip = mode === 'Bike / Motorcycle' || mode === 'Car / Road Trip';
  const vehicleInfo = isRoadTrip
    ? `\n- Vehicle: ${vehicle || 'Not specified (assume a common Indian model)'} (${fuelType || 'Petrol'})\n- User Mileage: ${mileage ? `${mileage} km/l` : 'Not provided (use a realistic real-world highway mileage estimate for the specified vehicle)'}`
    : '';

  const fuelRule = isRoadTrip
    ? `\n2. FUEL & DISTANCE MATH: Estimate the approximate round-trip road distance in km (including minor local sightseeing). Use the typical current ${fuelType || 'Petrol'} price in the starting state of ${origin || 'Delhi'} (mention the assumed ₹/litre rate and mileage used). Calculate fuel cost transparently: (Round-trip km ÷ Mileage) × Fuel Price. Add toll estimates if travelling by car.`
    : '';

  const tweakInstruction = tweak
    ? `\n- SPECIAL TWEAK REQUESTED BY USER: ${tweak}`
    : '';

  const prompt = `You are a practical Indian budget travel planner created by @luckshaya.wander for Instagram followers.
Address the user as "Hey Traveller!" (NEVER greet them as @luckshaya.wander).

Create a realistic, actionable trip itinerary with exact INR cost estimates based on these inputs:
- Starting City: ${origin || 'Delhi'}
- Destination: ${destination}
- Duration: ${days} days
- Total Budget: ₹${budget} (${people || 1} traveler(s))
- Mode of Travel: ${mode || 'Budget / Public Transport'}${vehicleInfo}
- Trip Vibe: ${vibe || 'Balanced & Offbeat'}${tweakInstruction}

Rules:
1. Keep the total estimated cost STRICTLY within ₹${budget}. Include a ~10% buffer if possible.${fuelRule}
3. Be honest: if the budget is too tight for the destination/days/mode/fuel, briefly suggest how to cut costs.
4. Format cleanly using simple plain text sections with emojis:
   - 💰 BUDGET BREAKDOWN (Show Fuel Calculation line clearly for Bike/Car, then Stay, Food, Tolls/Local/Activities, Buffer — with approximate ₹ amounts)
   - 🗓️ DAY-BY-DAY PLAN (Morning, Afternoon, Evening for each day — keep each bullet concise)
   - 💡 QUICK SAVING TIPS (2–3 crisp local tips)
5. Keep the tone friendly, crisp, and practical. No filler intro/outro.`;

  const models = [
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-flash-latest'
  ];

  try {
    let lastError = 'All AI models are currently busy. Please try again in a minute.';

    for (const model of models) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 2500
              }
            })
          }
        );

        clearTimeout(timeout);
        const data = await response.json();

        if (response.ok) {
          const itinerary =
            data?.candidates?.[0]?.content?.parts?.[0]?.text ||
            'No itinerary generated.';
          return res.status(200).json({ itinerary });
        }

        lastError = data?.error?.message || lastError;

        if (
          response.status !== 503 &&
          response.status !== 429 &&
          response.status !== 404 &&
          response.status !== 400
        ) {
          break;
        }
      } catch (err) {
        clearTimeout(timeout);
        lastError = err.name === 'AbortError' ? 'Model timed out, trying backup...' : lastError;
        continue;
      }
    }

    return res.status(503).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong while generating the plan.' });
  }
}
