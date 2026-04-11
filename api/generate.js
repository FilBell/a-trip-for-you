export const config = { runtime: 'edge' };

const VIBE_LABELS = {
  scenery: "Epic scenery (mountains, glaciers, dramatic landscapes)",
  wildlife: "Wildlife (bears, elk, whales, eagles)",
  food: "Food & culture (great restaurants, local spots, markets)",
  roadtrip: "Road trip (windows down, no fixed plan)",
  nature: "Wild nature (forests, lakes, quiet places)",
  cosy: "Cosy escapes (cabins, fires, hot chocolate)",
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
  const vibeText = vibes.map(v => VIBE_LABELS[v] || v).join(", ");
  const budgetText = BUDGET_LABELS[budget] || BUDGET_LABELS[1];
  const seasonText = SEASON_LABELS[season] || season;
  const isDriving = transport.includes("drive");

  const destinations = duration === 14
    ? ["Calgary (1 night)", "Banff (2 nights)", "Lake Louise (1 night)", "Icefields Parkway (drive day, 0 nights)", "Jasper (2 nights)", "Vancouver (3 nights)"]
    : duration === 21
    ? ["Calgary (1 night)", "Banff (3 nights)", "Lake Louise (2 nights)", "Icefields Parkway (1 night)", "Jasper (3 nights)", "Vancouver (4 nights)"]
    : ["Calgary (2 nights)", "Banff (4 nights)", "Lake Louise (3 nights)", "Icefields Parkway (1 night)", "Jasper (4 nights)", "Whistler (3 nights)", "Vancouver (4 nights)"];

  return `You are a witty travel writer. Plan a ${duration}-day western Canada trip.
Vibes: ${vibeText || "great all-round"}. Budget: ${budgetText}. Season: ${seasonText}.
Route: ${destinations.join(", ")}.

Return ONLY valid JSON, no markdown fences:
{"summary":"2 sentence intro specific to vibes+season","destinations":[{"id":"calgary","name":"Calgary","tagline":"short tagline","nights":1,"unsplash":"calgary","why":["reason","reason"],"dontMiss":["thing","thing"],"eat":[{"name":"place","desc":"why"},{"name":"place","desc":"why"}],"wildlife":"one sentence for ${seasonText}","stay":"specific hotel for this budget","personality":"one memorable sentence","viewpoint":null,"cosyNote":null,"drivingNote":${isDriving ? '"one tip"' : 'null'},"noDriverNote":${!isDriving ? '"how without a car"' : 'null'},"whaleSpecial":false,"paceNote":""}]}

Include every destination. Vancouver: whaleSpecial=true if season is late-june or early-sept.`;
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'ANTHROPIC_API_KEY not set' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  let selections;
  try { selections = await req.json(); }
  catch { return new Response(JSON.stringify({ error: 'Invalid request body' }), { status: 400, headers: { 'Content-Type': 'application/json' } }); }

  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      stream: true,
      messages: [{ role: 'user', content: buildPrompt(selections) }],
    }),
  });

  if (!anthropicRes.ok) {
    const errText = await anthropicRes.text();
    return new Response(JSON.stringify({ error: `Anthropic ${anthropicRes.status}: ${errText}` }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  // Stream SSE events from Anthropic directly to the browser
  return new Response(anthropicRes.body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
