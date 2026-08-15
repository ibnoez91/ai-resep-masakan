const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const fileInput = document.getElementById('file-upload');
const chatBox = document.getElementById('chat-box');
const submitButton = document.getElementById('send-btn');
const recordBtn = document.getElementById('record-btn');

const filePreviewContainer = document.getElementById('file-preview-container');
const filePreviewName = document.getElementById('file-preview-name');
const filePreviewSize = document.getElementById('file-preview-size');
const filePreviewIcon = document.getElementById('file-preview-icon');
const filePreviewBadge = document.getElementById('file-preview-badge');
const removeFileBtn = document.getElementById('remove-file-btn');

// Maintain conversation history for contextual multi-turn chat
const conversationHistory = [];

// Audio recording state
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let audioStream = null;

/**
 * Detects whether the file is an 'image', 'audio', or 'document'
 * @param {File} file
 * @returns {'image' | 'audio' | 'document'}
 */
function getFileCategory(file) {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();

  if (mime.startsWith('image/')) {
    return 'image';
  }

  if (
    mime.startsWith('audio/') ||
    /\.(mp3|wav|m4a|ogg|aac|flac|wma|weba|opus)$/i.test(name)
  ) {
    return 'audio';
  }

  // All other types (pdf, txt, csv, doc, docx, md, json, xls, etc.) are treated as documents
  return 'document';
}

// Handle file input changes
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (file) {
    const category = getFileCategory(file);
    filePreviewName.textContent = file.name;
    filePreviewSize.textContent = formatBytes(file.size);

    if (category === 'image') {
      filePreviewIcon.className = 'fa-solid fa-file-image file-icon';
      filePreviewBadge.textContent = 'IMAGE';
      filePreviewBadge.className = 'file-type-badge badge-image';
      input.placeholder = `Tanyakan sesuatu tentang gambar ${file.name}... (opsional)`;
    } else if (category === 'audio') {
      filePreviewIcon.className = 'fa-solid fa-file-audio file-icon';
      filePreviewBadge.textContent = 'AUDIO';
      filePreviewBadge.className = 'file-type-badge badge-audio';
      input.placeholder = `Beri instruksi transkrip/analisis audio ${file.name}... (opsional)`;
    } else {
      // Document
      if (file.name.toLowerCase().endsWith('.pdf') || file.type.includes('pdf')) {
        filePreviewIcon.className = 'fa-solid fa-file-pdf file-icon';
        filePreviewBadge.textContent = 'PDF';
      } else {
        filePreviewIcon.className = 'fa-solid fa-file-lines file-icon';
        filePreviewBadge.textContent = 'DOC';
      }
      filePreviewBadge.className = 'file-type-badge badge-document';
      input.placeholder = `Tanyakan isi dari dokumen ${file.name}... (opsional)`;
    }

    filePreviewContainer.style.display = 'flex';
    input.focus();
  } else {
    clearSelectedFile();
  }
});

// Remove selected file button
removeFileBtn.addEventListener('click', () => {
  clearSelectedFile();
});

function clearSelectedFile() {
  fileInput.value = '';
  filePreviewContainer.style.display = 'none';
  input.placeholder = 'Type your message or ask about the uploaded file...';
}

/**
 * Returns supported audio mime type for MediaRecorder in browser
 */
function getSupportedAudioMimeType() {
  const types = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
    'audio/aac'
  ];
  for (const type of types) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

/**
 * Starts recording audio from user microphone
 */
async function startRecording() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Browser Anda tidak mendukung perekaman audio.');
      return;
    }

    audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];

    const mimeType = getSupportedAudioMimeType();
    const options = mimeType ? { mimeType } : {};
    mediaRecorder = new MediaRecorder(audioStream, options);

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      const actualMime = mediaRecorder.mimeType || 'audio/webm';
      const cleanMime = actualMime.split(';')[0] || 'audio/webm';
      const blob = new Blob(audioChunks, { type: actualMime });

      if (blob.size === 0) {
        console.warn('Empty audio recording');
        return;
      }

      let ext = 'webm';
      if (cleanMime.includes('ogg')) ext = 'ogg';
      else if (cleanMime.includes('mp4') || cleanMime.includes('m4a')) ext = 'm4a';
      else if (cleanMime.includes('wav')) ext = 'wav';
      else if (cleanMime.includes('aac')) ext = 'aac';

      const audioFile = new File([blob], `voice_recording_${Date.now()}.${ext}`, { type: cleanMime });
      const audioUrl = URL.createObjectURL(blob);

      await handleSendAudioRecording(audioFile, audioUrl);
    };

    mediaRecorder.start(200);
    isRecording = true;
    updateRecordingUI(true);
  } catch (err) {
    console.error('Error accessing microphone:', err);
    alert(`Tidak dapat mengakses mikrofon: ${err.message || 'Izin ditolak'}`);
    resetRecordingState();
  }
}

/**
 * Stops ongoing audio recording
 */
function stopRecording() {
  if (mediaRecorder && isRecording) {
    isRecording = false;
    updateRecordingUI(false);
    mediaRecorder.stop();
    if (audioStream) {
      audioStream.getTracks().forEach((track) => track.stop());
      audioStream = null;
    }
  }
}

/**
 * Resets recording state and releases media stream
 */
function resetRecordingState() {
  isRecording = false;
  updateRecordingUI(false);
  if (audioStream) {
    audioStream.getTracks().forEach((track) => track.stop());
    audioStream = null;
  }
}

/**
 * Updates UI to show recording status
 * @param {boolean} recording
 */
function updateRecordingUI(recording) {
  if (!recordBtn) return;
  if (recording) {
    recordBtn.classList.add('recording');
    recordBtn.title = 'Hentikan rekaman dan kirim';
    recordBtn.innerHTML = '<i class="fa-solid fa-stop"></i>';
    input.placeholder = 'Sedang merekam suara... Klik tombol merah untuk selesai dan kirim.';
  } else {
    recordBtn.classList.remove('recording');
    recordBtn.title = 'Rekam Suara';
    recordBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
    input.placeholder = 'Type your message or ask about the uploaded file...';
  }
}

// Record button click event listener
if (recordBtn) {
  recordBtn.addEventListener('click', () => {
    if (!isRecording) {
      startRecording();
    } else {
      stopRecording();
    }
  });
}

/**
 * Sends recorded audio to /generate-from-audio endpoint
 * @param {File} audioFile
 * @param {string} audioUrl
 */
async function handleSendAudioRecording(audioFile, audioUrl) {
  const userTextPrompt = input.value.trim();
  const defaultPrompt = 'Tolong buatkan transkrip dari rekaman suara berikut dan berikan tanggapan atau informasi yang relevan seputar resep masakan/minuman.';
  const finalPrompt = userTextPrompt || defaultPrompt;

  // Clear input
  input.value = '';

  // 1. Show user message with audio preview
  appendUserMessage(userTextPrompt ? finalPrompt : '🎙️ Rekaman Suara', audioFile, 'audio', audioUrl);

  // 2. Show temporary "Thinking..." bot message
  const botMessageElement = appendMessage('bot', 'Thinking...');

  // Disable inputs while waiting for response
  setInputState(true);

  try {
    const formData = new FormData();
    formData.append('audio', audioFile);
    formData.append('prompt', finalPrompt);

    const response = await fetch('/generate-from-audio', {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || errData.message || 'Gagal memproses rekaman audio.');
    }

    const data = await response.json();

    // 3. Replace "Thinking..." message with AI response
    if (data && typeof data.result === 'string' && data.result.trim() !== '') {
      renderMarkdown(botMessageElement, data.result);
    } else {
      botMessageElement.textContent = 'Maaf, tidak ada respon yang diterima.';
    }
  } catch (error) {
    console.error('Error sending audio recording:', error);
    botMessageElement.innerHTML = `<span style="color: #dc3545;"><i class="fa-solid fa-triangle-exclamation"></i> Error: ${escapeHtml(error.message)}</span>`;
  } finally {
    setInputState(false);
    chatBox.scrollTop = chatBox.scrollHeight;
    input.focus();
  }
}

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  // If user is currently recording, clicking submit stops recording and sends it
  if (isRecording) {
    stopRecording();
    return;
  }

  const userMessage = input.value.trim();
  const selectedFile = fileInput.files[0];

  // Prevent sending empty submission if neither text nor file is present
  if (!userMessage && !selectedFile) return;

  let defaultPrompt = '';
  let endpoint = '/api/chat';
  let category = null;

  if (selectedFile) {
    category = getFileCategory(selectedFile);
    if (category === 'image') {
      endpoint = '/generate-from-image';
      defaultPrompt = 'Tolong jelaskan dan analisa gambar ini secara detail.';
    } else if (category === 'audio') {
      endpoint = '/generate-from-audio';
      defaultPrompt = 'Tolong buatkan transkrip dari rekaman berikut.';
    } else {
      endpoint = '/generate-from-document';
      defaultPrompt = 'Tolong buat ringkasan dari dokumen berikut.';
    }
  }

  const finalPrompt = userMessage || defaultPrompt;

  // 1. Clear input and add user message to UI
  input.value = '';
  appendUserMessage(finalPrompt, selectedFile, category);

  // 2. Show temporary "Thinking..." bot message
  const botMessageElement = appendMessage('bot', 'Thinking...');

  // Disable input & button while waiting for response
  setInputState(true);

  try {
    let response;

    if (selectedFile) {
      // 3A. File attached: Send multipart/form-data to specific endpoint
      const formData = new FormData();
      formData.append(category, selectedFile);
      formData.append('prompt', finalPrompt);

      response = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      });

      // Clear the file selection after sending
      clearSelectedFile();
    } else {
      // 3B. Text chat: Add to conversation history state & send to /api/chat
      conversationHistory.push({ role: 'user', text: finalPrompt });

      response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ conversation: conversationHistory }),
      });
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || errData.message || 'Failed to get response from server.');
    }

    const data = await response.json();

    // 4. Replace "Thinking..." message with AI response
    if (data && typeof data.result === 'string' && data.result.trim() !== '') {
      renderMarkdown(botMessageElement, data.result);
      if (!selectedFile) {
        conversationHistory.push({ role: 'model', text: data.result });
      }
    } else {
      botMessageElement.textContent = 'Maaf, tidak ada respon yang diterima.';
    }
  } catch (error) {
    console.error('Error in chat request:', error);
    botMessageElement.innerHTML = `<span style="color: #dc3545;"><i class="fa-solid fa-triangle-exclamation"></i> Error: ${escapeHtml(error.message)}</span>`;
  } finally {
    // Re-enable inputs and focus back on text box
    setInputState(false);
    chatBox.scrollTop = chatBox.scrollHeight;
    input.focus();
  }
});

/**
 * Appends a user message with optional file badge and optional audio player
 * @param {string} text
 * @param {File|null} file
 * @param {'image' | 'audio' | 'document' | null} category
 * @param {string|null} audioUrl
 */
function appendUserMessage(text, file, category, audioUrl = null) {
  const msg = document.createElement('div');
  msg.classList.add('message', 'user');

  if (file) {
    const fileBadge = document.createElement('div');
    fileBadge.classList.add('message-file-badge');
    
    let iconClass = 'fa-file-lines';
    if (category === 'image') iconClass = 'fa-file-image';
    else if (category === 'audio') iconClass = 'fa-file-audio';
    else if (file.name && file.name.toLowerCase().endsWith('.pdf')) iconClass = 'fa-file-pdf';
    
    fileBadge.innerHTML = `<i class="fa-solid ${iconClass}"></i> <span>${escapeHtml(file.name || 'Audio')}</span>`;
    msg.appendChild(fileBadge);
  }

  if (audioUrl) {
    const audioEl = document.createElement('audio');
    audioEl.controls = true;
    audioEl.src = audioUrl;
    msg.appendChild(audioEl);
  }

  if (text) {
    const textNode = document.createElement('div');
    textNode.textContent = text;
    msg.appendChild(textNode);
  }

  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

/**
 * Appends a plain message element to the chat box
 * @param {'user' | 'bot'} sender
 * @param {string} text
 * @returns {HTMLDivElement}
 */
function appendMessage(sender, text) {
  const msg = document.createElement('div');
  msg.classList.add('message', sender);
  msg.textContent = text;
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

/**
 * Basic markdown renderer for clean response formatting
 * @param {HTMLElement} element
 * @param {string} rawText
 */
function renderMarkdown(element, rawText) {
  let html = escapeHtml(rawText);

  // Code blocks: ```lang ... ```
  html = html.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (match, lang, code) => {
    return `<pre class="code-block"><div class="code-header">${lang || 'code'}</div><code>${code.trim()}</code></pre>`;
  });

  // Inline code: `code`
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');

  // Headings
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Bold & Italic
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Blockquotes
  html = html.replace(/^> (.*$)/gim, '<blockquote>$1</blockquote>');

  // Lists: Bullet items
  html = html.replace(/^\s*[-*]\s+(.*$)/gim, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

  // Line breaks to <br> for regular paragraphs
  html = html.replace(/\n\n/g, '<br><br>');
  html = html.replace(/\n/g, '<br>');

  element.innerHTML = html;
}

/**
 * Helper to escape HTML characters
 */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Format bytes into human-readable size
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Enables or disables form input fields
 * @param {boolean} disabled
 */
function setInputState(disabled) {
  input.disabled = disabled;
  if (submitButton) {
    submitButton.disabled = disabled;
  }
  if (recordBtn) {
    recordBtn.disabled = disabled;
  }
}


