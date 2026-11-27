require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const { JSDOM } = require('jsdom');
const createDOMPurify = require('dompurify');

// Initialize DOMPurify with a virtual DOM window from jsdom so it can run in Node.js.
const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

const app = express();
const PORT = process.env.PORT || 5002;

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

// POST /api/comments - SECURED: Sanitizes user input before saving to Supabase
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

  // SECURITY PATCH (Backend Input Sanitization):
  // DOMPurify parses the input and strips all HTML tags and event-handler attributes
  // (e.g., <script>, <img onerror=...>, javascript: URIs) when ALLOWED_TAGS is [].
  // This prevents malicious executable payloads from ever being persisted in the database.
  const sanitizedContent = DOMPurify.sanitize(content, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  }).trim();

  if (!sanitizedContent) {
    return res.status(400).json({
      error: 'Comment content was empty or contained only disallowed HTML/scripts.',
    });
  }

  const { data, error } = await supabase
    .from('comments')
    .insert([{ content: sanitizedContent }])
    .select('id, content, created_at')
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(201).json(data);
});

app.listen(PORT, () => {
  console.log(`[v2-secured] Backend server running on http://localhost:${PORT}`);
});
