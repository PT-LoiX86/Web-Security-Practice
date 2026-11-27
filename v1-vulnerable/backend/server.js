require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn(
    '[WARNING] SUPABASE_URL or SUPABASE_KEY is missing in .env. Database requests will fail until configured.'
  );
}

const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

// GET /api/comments - Retrieve all comments from Supabase
app.get('/api/comments', async (req, res) => {
  if (!supabase) {
    return res
      .status(500)
      .json({ error: 'Supabase is not configured. Check backend .env file.' });
  }

  const { data, error } = await supabase
    .from('comments')
    .select('id, content, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.json(data);
});

// POST /api/comments - VULNERABLE: Saves raw user input directly to Supabase without sanitization
app.post('/api/comments', async (req, res) => {
  if (!supabase) {
    return res
      .status(500)
      .json({ error: 'Supabase is not configured. Check backend .env file.' });
  }

  const { content } = req.body;

  if (typeof content !== 'string' || content.trim() === '') {
    return res.status(400).json({ error: 'Comment content is required.' });
  }

  // VULNERABILITY: No input sanitization or validation against HTML/JS payloads.
  // Malicious scripts (e.g., <img src=x onerror=alert('XSS')>) are stored verbatim.
  const { data, error } = await supabase
    .from('comments')
    .insert([{ content }])
    .select('id, content, created_at')
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(201).json(data);
});

app.listen(PORT, () => {
  console.log(`[v1-vulnerable] Backend server running on http://localhost:${PORT}`);
});
