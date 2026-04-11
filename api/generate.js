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

  const destinations =
    duration === 14
      ? ["Calgary (1 night)", "Banff (2 nights)", "Lake Louise (1 night)", "Icefields Parkway (drive day)", "Jasper (2 nights)", "Vancouver (3 nights)"]
      : duration === 21
      ? ["Calgary (1 night)", "Banff (3 nights)", "Lake Louise (2 nights)", "Icefields Parkway (1 night at Glacier View Lodge)", "Jasper (3 nights)", "Vancouver (4 nights)"]
      : ["Calgary (2 nights)", "Banff (4 nights)", "Lake Louise (3 nights)", "Icefields Parkway (1 night)", "Jasper (4 nights)", "Whistler (3 nights)", "Vancouver (4 nights)"];

  return `You are a knowledgeable, warm, and witty travel writer helping plan a ${duration}-day trip through western Canada. You write with personality — honest, specific, occasionally funny, never generic.

The traveller's preferences:
- Vibes they want: ${vibeText || "a great all-round trip"}
- Transport: ${transportText || "flexible"}
- Budget: ${budgetText}
- Season: ${seasonText}
- Duration: ${duration} days

The route covers these destinations in order:
${destinations.join("\n")}

Generate a detailed trip plan as a JSON object with this exact structure:

{
  "summary": "2-3 sentence intro. Reference the season, vibes, and what makes this combination special. Personal and specific.",
  "budgetBlurb": "2-3 sentences of honest advice for this budget level in Canada.",
  "destinations": [
    {
      "id": "calgary",
      "name": "Calgary",
      "tagline": "Short punchy tagline — honest, not tourist-brochure",
      "nights": 1,
      "unsplash": "calgary",
      "why": ["Specific reason 1", "Specific reason 2", "Specific reason 3"],
      "dontMiss": ["Specific thing 1", "Specific thing 2", "Specific thing 3"],
      "eat": [
        {"name": "Restaurant name", "desc": "what it is and why go"},
        {"name": "Restaurant name", "desc": "what it is and why go"},
        {"name": "Restaurant name", "desc": "what it is and why go"}
      ],
      "wildlife": "Specific wildlife info for ${seasonText}. Concrete — what species, when, where.",
      "stay": "Specific hotel/lodge for this budget. Name it, say why.",
      "paceNote": "1 sentence honest pace note.",
      "personality": "1 beautiful sentence capturing the spirit of this place.",
      "viewpoint": ${vibes.includes("scenery") ? '"Best specific viewpoint here"' : "null"},
      "cosyNote": ${vibes.includes("cosy") ? '"Specific cosy tip"' : "null"},
      "drivingNote": ${isDriving ? '"Specific driving tip for this leg"' : "null"},
      "trainNote": ${isTrain ? '"Rocky Mountaineer or train info"' : "null"},
      "noDriverNote": ${!isDriving ? '"How to get here without a car — specific services"' : "null"},
      "whaleSpecial": false
    }
  ]
}

Rules:
- Include all destinations in order with correct night counts
- Tailor wildlife notes specifically to ${seasonText}
- Tailor accommodation to: ${budgetText}
- For Vancouver, set "whaleSpecial": true if season is late-june or early-sept
- Icefields Parkway: nights = 0 for 14-day trips, 1 for 21 or 28-day trips
- Return ONLY valid JSON — no markdown fences, no explanation, just the JSON object`;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY not configured" });
  }

  res.setHeader("Access-Control-Allow-Origin", "*");

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 4000,
        messages: [
          {
            role: "user",
            content: buildPrompt(req.body),
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(500).json({ error: `Anthropic API error ${response.status}: ${errText}` });
    }

    const data = await response.json();
    const text = data.content[0].text.trim();

    // Strip markdown fences if Claude adds them anyway
    const cleaned = text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    const parsed = JSON.parse(cleaned);

    return res.status(200).json(parsed);
  } catch (err) {
    console.error("Generate error:", err);
    return res.status(500).json({ error: err.message || "Failed to generate trip plan" });
  }
};
