// Vercel runs this every six hours (see "crons" in vercel.json). It makes one small read of the
// database so that Supabase's free plan sees regular use and does not pause the project.
// It looks up a board that does not exist, so it never touches or returns anyone's notes.
global.window = {};
require('../config.js');
const { supabaseUrl, supabaseKey } = global.window.VS_CONFIG;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/vs_get_board`, {
      method: 'POST',
      headers: { apikey: supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_board: '00000000-0000-4000-8000-000000000000', p_token: 'keepalive-check-only' }),
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) throw new Error(`database answered ${r.status}`);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('keepalive failed:', e.message);
    res.status(500).json({ ok: false });
  }
};
