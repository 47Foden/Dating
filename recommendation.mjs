const activities = {
  cafe: { query: '조용한 카페', minutes: 45, indoor: true },
  gallery: { query: '실내 미술관 전시', minutes: 50, indoor: true },
  bookstore: { query: '독립서점', minutes: 35, indoor: true },
  bowling: { query: '실내 볼링장', minutes: 60, indoor: true },
  arcade: { query: '실내 오락실', minutes: 45, indoor: true },
  park: { query: '산책 공원', minutes: 40, indoor: false },
};

export async function recommendActivity({ mood, menu, weather }, apiKey, send = fetch) {
  const allowed = Object.keys(activities).filter((id) => weather !== 'wet' || activities[id].indoor);
  const response = await send('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(7000),
    body: JSON.stringify({
      model: 'gpt-5.4-mini',
      store: false,
      max_output_tokens: 120,
      instructions: 'Pick one date activity before the meal for the given preferences and forecast. Active prefers physical or playful activities, calm prefers quiet ones. Consider the meal as context. Choose an allowed ID only.',
      input: JSON.stringify({ mood, menu, weather, activities: allowed.map((id) => [id, activities[id].query]) }),
      text: { format: { type: 'json_schema', name: 'date_activity', strict: true, schema: {
        type: 'object', properties: { activity: { type: 'string', enum: allowed } },
        required: ['activity'], additionalProperties: false,
      } } },
    }),
  });
  if (!response.ok) throw Error('OpenAI recommendation request failed');
  const result = await response.json();
  if (result.status !== 'completed') throw Error('OpenAI recommendation was incomplete');
  const output = result.output?.flatMap((item) => item.content || []).find((item) => item.type === 'output_text');
  const { activity } = JSON.parse(output?.text || '{}');
  if (!allowed.includes(activity)) throw Error('Invalid activity');
  const { query, minutes } = activities[activity];
  return { query, minutes };
}
