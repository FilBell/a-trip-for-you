const Anthropic = require("@anthropic-ai/sdk");

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const VIBE_LABELS = {
  scenery: "Epic scenery (mountains, glaciers, dramatic landscapes)",
  wildlife: "Wildlife (bears, elk, whales, eagles)",
  food: "Food & culture (great restaurants, local spots, markets)",
  roadtrip: "Road trip (windows down, no fixed plan)",
  nature: "Wild nature (forests, lakes, quiet places)",
  cosy: "Cosy escapes (cabins, fires, hot chocolate)",
};

const TRANSPORT_LABELS = {
  fly: "Flying between cities",
  drive: "Self-driving / road trip",
  train: "Train (interested in Rocky Mountaineer)",
  coach: "Coach / organised transfers",
};

const BUDGET_LABELS = [
  "Mindful (Airbnbs, self-catering, local eats)",
  "Considered (nice places, good dinners, occasional upgrade)",
  "Doing this properly (above average everything)",
  "No limits (lodges, tasting menus, private experiences)",
];

const SEASON_LABELS = {
  "late-june": "Late June",
  "early-sept": "Early September",
  "july-aug": "July–August",
  winter: "Winter (January–February)",
};

function buildPrompt(selections) {
  const { vibes = [], transport = [], duration = 21, budget = 1, season = "early-sept" } = selections;

  const vibeText = vibes.map((v) => VIBE_LABELS[v] || v).join(", ");
  const transportText = transport.map((t) => TRANSPORT_LABELS[t] || t).join(", ");
  const budgetText = BUDGET_LABELS[budget] || BUDGET_LABELS[1];
  const seasonText = SEASON_LABELS[season] || season;
  const isDriving = transport.includes("drive");
  const isTrain = transport.includes("train");

  // Determine destinations based on duration
  const destinations =
    duration === 14
      ? ["Calgary (1 night)", "Banff (2 nights)", "Lake Louise (1 night)", "Icefields Parkway (drive day)", "Jasper (2 nights)", "Vancouver (3 nights)"]
      : duration === 21
      ? ["Calgary (1 night)", "Banff (3 nights)", "Lake Louise (2 nights)", "Icefields Parkway (1 night at Glacier View Lodge)", "Jasper (3 nights)", "Vancouver (4 nights)"]
      : ["Calgary (2 nights)", "Banff (4 nights)", "Lake Louise (3 nights)", "Icefields Parkway (1 night)", "Jasper (4 nights)", "Whistler (3 nights)", "Vancouver (4 nights)"];

  return `You are a knowledgeable, warm, and witty travel writer helping plan a ${duration}-day trip through western Canada. You write with personality — honest, specific, occasionally funny, never generic. Think Everywoman meets Condé Nast Traveller.

The traveller's preferences:
- Vibes they want: ${vibeText || "a great all-round trip"}
- Transport: ${transportText || "flexible"}
- Budget: ${budgetText}
- Season: ${seasonText}
- Duration: ${duration} days

The route covers these destinations in order:
${destinations.join("\n")}

Generate a detailed trip plan as a JSON object. The JSON must be valid and complete. Use this exact structure:

{
  "summary": "2-3 sentence intro for this specific trip. Reference the season, vibes, and what makes this combination special. Personal and specific, not generic.",
  "budgetBlurb": "2-3 sentences of honest, specific advice for this budget level in Canada. What they'll get, what to prioritise.",
  "destinations": [
    {
      "id": "calgary",
      "name": "Calgary",
      "tagline": "Short punchy tagline — honest, not tourist-brochure",
      "nights": 1,
      "why": ["Specific reason 1", "Specific reason 2", "Specific reason 3"],
      "dontMiss": ["Specific thing 1", "Specific thing 2", "Specific thing 3"],
      "eat": [
        {"name": "Restaurant name", "desc": "what it's known for, why go"},
        {"name": "Restaurant name", "desc": "what it's known for, why go"},
        {"name": "Restaurant name", "desc": "what it's known for, why go"}
      ],
      "wildlife": "Specific wildlife info for this destination in ${seasonText}. Be concrete — what species, when, where exactly.",
      "stay": "Specific accommodation recommendation for this budget level. Name the place, say why.",
      "paceNote": "1 sentence honest pace note — what the rhythm feels like here.",
      "personality": "1 italic-worthy sentence that captures the spirit of this place. Poetic but true.",
      "viewpoint": ${vibes.includes("scenery") ? '"Best specific viewpoint or photo spot here"' : "null"},
      "cosyNote": ${vibes.includes("cosy") ? '"Specific cosy tip — cabin, hot spring, fireplace spot"' : "null"},
      "drivingNote": ${isDriving ? '"Specific driving tip for this leg — road conditions, scenic detours, parking"' : "null"},
      "trainNote": ${isTrain ? '"Rocky Mountaineer or train-specific info for this destination"' : "null"},
      "noDriverNote": ${!isDriving ? '"How to get here and around without a car — specific services, shuttle names"' : "null"},
      "unsplash": "single search keyword for Unsplash photo (e.g. banff, vancouver, jasper)",
      "whaleSpecial": false
    }
  ]
}

Important rules:
- All destinations must be included in order
- Tailor wildlife notes specifically to ${seasonText} — don't be generic
- Tailor accommodation to ${budgetText} — be specific with hotel/lodge names
- If the traveller wants wildlife, lead with the best wildlife moments
- If the traveller wants food, make the eat section richer
- For Vancouver, set "whaleSpecial": true if season is late-june or early-sept
- The Icefields Parkway entry: set nights to 0 if it's a drive-through day (14-day trip), or 1 for 21/28-day trips
- Keep "personality" lines genuinely beautiful — this is the memorable bit
- Return ONLY valid JSON, no markdown, no explanation`;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const selections = req.body;

  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");

  try {
    const message = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 4000,
      messages: [
        {
          role: "user",
          content: buildPrompt(selections),
        },
      ],
    });

    const text = message.content[0].text.trim();

    // Parse and validate the JSON
    const data = JSON.parse(text);

    return res.status(200).json(data);
  } catch (err) {
    console.error("Generate error:", err);
    return res.status(500).json({ error: "Failed to generate trip plan", detail: err.message });
  }
}
