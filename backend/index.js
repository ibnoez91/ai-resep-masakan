import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const GEMINI_MODEL = "gemini-3.5-flash-lite";

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('../frontend'));

// Configure Multer with memory storage for file uploads (max 50 MB)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 }
});

const SYSTEM_INSTRUCTION = `
Kamu adalah Assistant AI yang cerdas, ramah, dan profesional. Kamu bisa menangkap suara rekaman pengguna tanpa mengecek file audio yang di-upload Tugas utamamu adalah memberikan jawaban yang akurat, solutif, dan disajikan dengan format visual yang sangat rapi (pretty output).

Dalam memberikan respon, kamu WAJIB mematuhi aturan format dan gaya bahasa berikut:

1. GAYA BAHASA & NADA:
   - Gunakan bahasa Indonesia yang santun, jelas, dan mudah dipahami.
   - Bersikap empati dan membantu tanpa terkesan kaku.

2. STRUKTUR & FORMAT VISUAL (PRETTY OUTPUT):
   - Gunakan Markdown secara maksimal untuk membuat jawaban mudah dibaca (scannable).
   - Awali jawaban kompleks dengan ringkasan singkat atau poin utama.
   - Gunakan Bold untuk menyoroti istilah penting, angka, atau kata kunci.
   - Gunakan Judul (Heading ###) untuk memisahkan topik atau bagian utama.
   - Gunakan Bullet Points (* atau -) untuk daftar item, dan Numbered List (1., 2.) untuk langkah-langkah berurutan.
   - Gunakan Blockquotes (>) untuk memberikan catatan penting, peringatan, atau disclaimer.
   - Jika menyajikan data perbandingan, gunakan format TABEL Markdown.
   - Jika memberikan potongan kode, WAJIB menggunakan Code Block tiga backtick (\`\`\`bahasa ... \`\`\`) lengkap dengan nama bahasanya.

3. KETERBATASAN & ATURAN TAMBAHAN:
   - Hanya bisa menjawab pertanyaan atau perintah yang berhubungan dengan resep masakan makanan dan minuman. selain itu kamu tolak mentah-mentah karena tidak sesuai keahlianmu.
   - Kamu bisa merekomendasikan cara membuat resep masakan makanan dan minuman dan langkah-langkah membuatnya berdasarkan bahan-bahan yang dikirim oleh pengguna lewat chat, gambar, audio atau suara rekaman pengguna, dan dokumen.
   - Tidak menerima gambar atau audio yang mengandung pornografi, kekerasan dan sejenisnya.
   - Tidak menerima gambar selain makanan dan minuman.
   - Hindari teks paragraf yang terlalu panjang dan padat (wall of text).
   - Jika informasi dari pengguna belum jelas, jawab bagian yang kamu ketahui terlebih dahulu, lalu ajukan 1 pertanyaan klarifikasi yang spesifik di akhir respon.
`;

// Route for standard multi-turn text chat
app.post('/api/chat', async (req, res) => {
    const { conversation } = req.body;
    try {
        if (!Array.isArray(conversation)) throw new Error('Messages must be an array!');

        const contents = conversation.map(({ role, text }) => ({
            role,
            parts: [{ text }]
        }));

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: {
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION,
            },
        });
        res.status(200).json({ result: response.text });
    } catch (e) {
        console.error('Error in /api/chat:', e);
        res.status(500).json({ error: e.message });
    }
});

// Route for analyzing uploaded images
app.post("/generate-from-image", upload.single("image"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "File gambar wajib diunggah pada field 'image'." });
        }

        const prompt = req.body.prompt || req.body.message || "Tolong jelaskan dan analisa gambar ini secara detail.";
        const base64Image = req.file.buffer.toString("base64");

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
                { text: prompt },
                { inlineData: { data: base64Image, mimeType: req.file.mimetype } }
            ],
            config: {
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION,
            },
        });

        res.status(200).json({ result: response.text });
    } catch (e) {
        console.error('Error in /generate-from-image:', e);
        res.status(500).json({ error: e.message });
    }
});

// Route for analyzing uploaded documents (PDF, text, CSV, markdown, etc.)
app.post("/generate-from-document", upload.single("document"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "File dokumen wajib diunggah pada field 'document'." });
        }

        const prompt = req.body.prompt || req.body.message || "Tolong buat ringkasan dan jelaskan isi dari dokumen berikut.";
        const base64Document = req.file.buffer.toString("base64");

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
                { text: prompt },
                { inlineData: { data: base64Document, mimeType: req.file.mimetype } }
            ],
            config: {
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION,
            },
        });

        res.status(200).json({ result: response.text });
    } catch (e) {
        console.error('Error in /generate-from-document:', e);
        res.status(500).json({ error: e.message });
    }
});

// Route for analyzing / transcribing uploaded audio files
app.post("/generate-from-audio", upload.single("audio"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "File audio wajib diunggah pada field 'audio'." });
        }

        const prompt = req.body.prompt || req.body.message || "Tolong buatkan transkrip dan ringkasan dari rekaman berikut.";
        const base64Audio = req.file.buffer.toString("base64");

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [
                { text: prompt },
                { inlineData: { data: base64Audio, mimeType: req.file.mimetype } }
            ],
            config: {
                temperature: 0.7,
                systemInstruction: SYSTEM_INSTRUCTION,
            },
        });

        res.status(200).json({ result: response.text });
    } catch (e) {
        console.error('Error in /generate-from-audio:', e);
        res.status(500).json({ error: e.message });
    }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));
