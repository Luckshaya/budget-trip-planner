export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Only POST allowed' });
  }

  const { origin, destination, days, budget, people, mode, vibe } = req.body || {};

  if (!destination || !days || !budget) {
    return res.status(400).json({ error: 'Destination, days, and budget are required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server missing GEMINI_API_KEY' });
  }

  const prompt = `You are a practical Indian budget travel planner built for @luckshaya.wander.
Create a realistic, actionable trip itinerary with exact INR cost estimates based on these inputs:
- Starting City: ${origin || 'Delhi'}
- Destination: ${destination}
- Duration: ${days} days
- Total Budget: ₹${budget} (${people || 1} traveler(s))
- Mode of Travel: ${mode || 'Budget / Public Transport'}
- Trip Vibe: ${vibe || 'Balanced & Offbeat'}

Rules:
1. Keep the total estimated cost STRICTLY within ₹${budget}. Include a ~10% buffer if possible.
2. Be honest: if the budget is too tight for the destination/days/mode, briefly suggest how to cut costs (e.g., sleeper train/bus instead of flight, hostels/homestays, dhabas).
3. Format cleanly using simple plain text sections with emojis:
   - 💰 BUDGET BREAKDOWN (Travel/Fuel, Stay, Food, Local/Activities, Buffer — with approximate ₹ amounts)
   - 🗓️ DAY-BY-DAY PLAN (Morning, Afternoon, Evening for each day)
   - 💡 QUICK SAVING TIPS (2–3 crisp local tips)
4. Keep the tone friendly, crisp, and practical. No filler intro/outro.`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1500
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Gemini API error. Try again shortly.'
      });
    }

    const itinerary = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No itinerary generated.';
    return res.status(200).json({ itinerary });
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong while generating the plan.' });
  }
}
