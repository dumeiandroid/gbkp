// Cloudflare Worker: DOC/DOCX -> PDF lewat iLoveAPI
// Buat 2 Secret di Worker: ILOVE_SECRET (secret key iLoveAPI) dan APP_KEY (sandi buatan Anda)
const CORS = {
  'Access-Control-Allow-Origin': '*',   // boleh diganti domain halaman upload Anda
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'X-Custom-Auth',
};

export default {
  async fetch(req, env) {
    const reply = (body, status = 200, type = 'text/plain') =>
      new Response(body, {status, headers: {...CORS, 'Content-Type': type}});

    if (req.method === 'OPTIONS') return new Response(null, {headers: CORS});
    if (req.method !== 'POST') return reply('Method tidak didukung', 405);
    if (!env.APP_KEY || req.headers.get('X-Custom-Auth') !== env.APP_KEY) return reply('Sandi konversi salah', 401);

    try {
      const file = (await req.formData()).get('file');
      if (!file || !/\.docx?$/i.test(file.name)) return reply('Kirim file .doc atau .docx', 400);

      const auth = {'X-Api-Key': env.ILOVE_SECRET};
      const call = async (url, options = {}) => {
        const res = await fetch(url, {...options, headers: {...auth, ...options.headers}});
        if (!res.ok) throw new Error(`iLoveAPI ${res.status}: ${await res.text()}`);
        return res;
      };

      const {server, task} = await (await call('https://api.ilovepdf.com/v1/start/officepdf')).json();

      const fd = new FormData();
      fd.append('task', task);
      fd.append('file', file, file.name);
      const {server_filename} = await (await call(`https://${server}/v1/upload`, {method: 'POST', body: fd})).json();

      await call(`https://${server}/v1/process`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({task, tool: 'officepdf', files: [{server_filename, filename: file.name}]}),
      });

      const pdf = await call(`https://${server}/v1/download/${task}`);
      return reply(pdf.body, 200, 'application/pdf');
    } catch (e) {
      return reply(e.message, 502);
    }
  },
};
