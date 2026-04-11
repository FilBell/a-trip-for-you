export const config = { runtime: 'edge' };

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
      ? ["Calgary (1 night)", "Banff (3 nights)", "Lake Louise (2 nights)", "Icefields Parkway (1 night)", "Jasper (3 nights)", "Vancouver (4 nights)"]
      : ["Calgary (2 nights)", "Banff (4 nights)", "Lake Louise (3 nights)", "Icefields Parkway (1 night)", "Jasper (4 nights)", "Whistler (3 nights)", "Vancouver (4 nights)"];

  return `You are a witty, specific travel writer planning a ${duration}-day western Canada trip.

Traveller preferences:
- Vibes: ${vibeText || "great all-round trip"}
- Transport: ${transportText || "flexible"}
- Budget: ${budgetText}
- Season: ${seasonText}

Route (in order): ${destinations.join(", ")}

Return a JSON object with this structure:
{
  "summary": "2-3 sentences intro, specific to their vibes and season",
  "budgetBlurb": "2-3 sentences of honest budget advice for Canada",
  "destinations": [
    {
      "id": "calgary",
      "name": "Calgary",
      "tagline": "punchy honest tagline",
      "nights": 1,
      "unsplash": "calgary",
      "why": ["reason 1", "reason 2", "reason 3"],
      "dontMiss": ["thing 1", "thing 2", "thing 3"],
      "eat": [{"name": "place", "desc": "why go"}, {"name": "place", "desc": "why go"}, {"name": "place", "desc": "why go"}],
      "wildlife": "specific wildlife for ${seasonText} at this destination",
      "stay": "specific hotel for this budget",
      "paceNote": "one honest sentence about pace",
      "personality": "one beautiful sentence capturing this place",
      "viewpoint": ${vibes.includes("scenery") ? '"best viewpoint here"' : "null"},
      "cosyNote": ${vibes.includes("cosy") ? '"specific cosy tip"' : "null"},
      "drivingNote": ${isDriving ? '"driving tip for this leg"' : "null"},
      "trainNote": ${isTrain ? '"train info"' : "null"},
      "noDriverNote": ${!isDriving ? '"how to get here without a car"' : "null"},
      "whaleSpecial": false
    }
  ]
}

Include all destinations in order. For Vancouver set whaleSpecial: true if season is late-june or early-sept. Icefields nights: 0 for 14-day, 1 for 21 or 28-day. Return ONLY the JSON object, no markdown.`;
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'ANTHROPIC_API_KEY not configured' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  try {
    const selections = await req.json();

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 3000,
        messages: [{ role: 'user', content: buildPrompt(selections) }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return new Response(JSON.stringify({ error: `Anthropic error ${response.status}: ${errText}` }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }

    const data = await response.json();
    const text = data.content[0].text.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed = JSON.parse(text);

    return new Response(JSON.stringify(parsed), { status: 200, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Failed to generate trip plan' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
