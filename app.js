// --- DOM Elements ---
const pdfUpload = document.getElementById('pdf-upload');
const uploadContainer = document.getElementById('upload-container');
const pdfViewer = document.getElementById('pdf-viewer');
const epubViewer = document.getElementById('epub-viewer');
const epubControls = document.getElementById('epub-controls');
const epubPrev = document.getElementById('epub-prev');
const epubNext = document.getElementById('epub-next');
const closeDocBtn = document.getElementById('close-doc-btn');
const epubFontIncrease = document.getElementById('epub-font-increase');
const epubFontDecrease = document.getElementById('epub-font-decrease');

const chatHistory = document.getElementById('chat-history');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');

const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const saveSettingsBtn = document.getElementById('save-settings-btn');
const apiKeyInput = document.getElementById('api-key-input');
const epubFontSizeInput = document.getElementById('epub-font-size-input');

const resizeHandle = document.getElementById('resize-handle');
const rightPane = document.getElementById('chat-pane');

// --- Context & State ---
let apiKey = localStorage.getItem('gemini_api_key') || '';
let defaultEpubFontSize = parseInt(localStorage.getItem('epub_font_size')) || 100;
let chatContext = [
    {
        role: "user",
        parts: [{ text: "You are an intelligent AI assistant built into a PDF reader app. You will help the user understand, summarize, translate, and interact with the text they provide from their PDF. You are also fully capable of analyzing and translating Hindi text if requested. Always keep your answers accurate and well-formatted." }]
    },
    {
        role: "model",
        parts: [{ text: "I understand! I'm ready to help you analyze and understand any text from your PDF, including text in Hindi. Just paste the text here or ask me questions about it, and I'll do my best to assist you." }]
    }
];

// Initialize Settings
if (apiKey) {
    apiKeyInput.value = apiKey;
}
epubFontSizeInput.value = defaultEpubFontSize;

// --- Document Management Using File Input ---
let book = null;
let rendition = null;
let currentFontSize = defaultEpubFontSize;
let currentPdfUrl = null;
let selectedText = '';

pdfUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    handleDocumentLoad(file);
});

// --- Generic Document Load Logic ---
function handleDocumentLoad(file) {
    if (file.type === 'application/pdf') {
        if (currentPdfUrl) URL.revokeObjectURL(currentPdfUrl);
        currentPdfUrl = URL.createObjectURL(file);
        // Load in iframe
        pdfViewer.src = currentPdfUrl + "#toolbar=1&navpanes=0&scrollbar=1";

        // Update UI
        uploadContainer.classList.add('hidden');
        pdfViewer.classList.remove('hidden');
        closeDocBtn.classList.remove('hidden');
    } else if (file.name.toLowerCase().endsWith('.epub') || file.type === 'application/epub+zip') {
        document.getElementById('loading-overlay').classList.remove('hidden');
        const reader = new FileReader();
        reader.onload = function (e) {
          try {
            const arrayBuffer = e.target.result;

            // Initialize ePub.js
            book = ePub(arrayBuffer);
            rendition = book.renderTo("epub-viewer", {
                width: "100%",
                height: "100%",
                spread: "none",
                manager: "continuous",
                flow: "paginated"
            });

            rendition.themes.default({
                "body": {
                    "padding-top": "20px !important",
                    "padding-bottom": "40px !important",
                }
            });
            rendition.themes.fontSize(`${currentFontSize}%`);

            rendition.display().then(() => {
                document.getElementById('loading-overlay').classList.add('hidden');
            });

            // Load Table of Contents
            book.loaded.navigation.then(nav => {
                buildTOC(nav.toc);
            });

            // Text selection → Ask AI
            rendition.on("selected", (cfiRange) => {
                book.getRange(cfiRange).then(range => {
                    const text = range.toString().trim();
                    if (text) {
                        selectedText = text;
                        document.getElementById('selection-popup').classList.remove('hidden');
                    }
                });
            });

            // ePub.js uses an iframe internally, which swallows keyboard events.
            // We hook into its internal keyup event and dispatch it back to the main document
            rendition.on("keyup", (event) => {
                const keyEvent = new KeyboardEvent("keyup", {
                    key: event.key,
                    code: event.code
                });
                document.dispatchEvent(keyEvent);
            });

            // Update UI
            uploadContainer.classList.add('hidden');
            epubViewer.classList.remove('hidden');
            epubControls.classList.remove('hidden');
            closeDocBtn.classList.remove('hidden');
          } catch (err) {
            document.getElementById('loading-overlay').classList.add('hidden');
            console.error('Error loading EPUB:', err);
            alert('Failed to load EPUB. The file may be corrupted or unsupported.');
          }
        };
        reader.readAsArrayBuffer(file);
    } else {
        alert('Please select a valid PDF or EPUB file.');
    }
}

// EPUB Navigation Hooks
epubPrev.addEventListener('click', () => {
    if (rendition) rendition.prev();
});

epubNext.addEventListener('click', () => {
    if (rendition) rendition.next();
});

// EPUB Font Size Hooks
epubFontIncrease.addEventListener('click', () => {
    if (rendition) {
        currentFontSize += 10;
        rendition.themes.fontSize(`${currentFontSize}%`);
    }
});

epubFontDecrease.addEventListener('click', () => {
    if (rendition) {
        // Prevent font from becoming too small
        if (currentFontSize > 50) {
            currentFontSize -= 10;
            rendition.themes.fontSize(`${currentFontSize}%`);
        }
    }
});

// Keyboard Navigation
document.addEventListener('keyup', (e) => {
    if (!rendition) return;

    // Don't page turn if user is typing in the chat!
    if (document.activeElement === chatInput || document.activeElement === apiKeyInput) return;

    if (e.key === "ArrowLeft") {
        rendition.prev();
    } else if (e.key === "ArrowRight") {
        rendition.next();
    }
});

// --- Close Document Logic ---
closeDocBtn.addEventListener('click', () => {
    // Clear PDF
    if (currentPdfUrl) {
        URL.revokeObjectURL(currentPdfUrl);
        currentPdfUrl = null;
    }
    pdfViewer.src = '';
    pdfViewer.classList.add('hidden');

    // Clear EPUB
    if (book) {
        book.destroy();
        book = null;
        rendition = null;
        epubViewer.innerHTML = '';
    }
    epubViewer.classList.add('hidden');
    epubControls.classList.add('hidden');

    // Hide TOC and selection popup
    document.getElementById('toc-sidebar').classList.add('hidden');
    document.getElementById('selection-popup').classList.add('hidden');
    document.getElementById('toc-list').innerHTML = '';

    // Reset Shared UI
    closeDocBtn.classList.add('hidden');
    uploadContainer.classList.remove('hidden');
    pdfUpload.value = '';
});

// Drag and drop for PDF
const pdfPane = document.getElementById('pdf-pane');
pdfPane.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (!uploadContainer.classList.contains('hidden')) {
        uploadContainer.style.borderColor = 'var(--accent)';
    }
});
pdfPane.addEventListener('dragleave', (e) => {
    e.preventDefault();
    if (!uploadContainer.classList.contains('hidden')) {
        uploadContainer.style.borderColor = 'var(--border-color)';
    }
});
pdfPane.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!uploadContainer.classList.contains('hidden')) {
        uploadContainer.style.borderColor = 'var(--border-color)';
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        handleDocumentLoad(file);
    }
});

// --- Resizable Split-pane ---
let isResizing = false;
resizeHandle.addEventListener('mousedown', (e) => {
    isResizing = true;
    document.body.style.cursor = 'col-resize';
    // Prevent the iframes/canvas from stealing mouse events during resize
    pdfViewer.style.pointerEvents = 'none';
    epubViewer.style.pointerEvents = 'none';
});

document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;

    // New width for the right pane
    const newWidth = window.innerWidth - e.clientX;

    // Constrain width
    if (newWidth > 300 && newWidth < Math.min(800, window.innerWidth * 0.7)) {
        rightPane.style.width = `${newWidth}px`;
    }
});

document.addEventListener('mouseup', () => {
    if (isResizing) {
        isResizing = false;
        document.body.style.cursor = 'default';
        pdfViewer.style.pointerEvents = 'auto'; // allow iframe to react again
        epubViewer.style.pointerEvents = 'auto';

        // Tell EPUB to recount pagination/boundaries based on new container size
        if (rendition) {
            rendition.resize();
        }
    }
});

// --- Settings Modal Logic ---
settingsBtn.addEventListener('click', () => {
    settingsModal.classList.remove('hidden');
});

closeSettingsBtn.addEventListener('click', () => {
    settingsModal.classList.add('hidden');
});

// Close modal when clicking on backdrop
settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
        settingsModal.classList.add('hidden');
    }
});

saveSettingsBtn.addEventListener('click', () => {
    apiKey = apiKeyInput.value.trim();
    if (apiKey) {
        localStorage.setItem('gemini_api_key', apiKey);
    } else {
        localStorage.removeItem('gemini_api_key');
    }

    // Save and apply font size immediately if there's an open EPUB
    let newFontSize = parseInt(epubFontSizeInput.value.trim());
    if (!isNaN(newFontSize) && newFontSize >= 50 && newFontSize <= 300) {
        defaultEpubFontSize = newFontSize;
        localStorage.setItem('epub_font_size', defaultEpubFontSize);

        if (rendition) {
            currentFontSize = defaultEpubFontSize;
            rendition.themes.fontSize(`${currentFontSize}%`);
        }
    } else {
        // Reset to invalid value in UI to default
        epubFontSizeInput.value = defaultEpubFontSize;
    }

    // Give feedback
    const originalText = saveSettingsBtn.textContent;
    saveSettingsBtn.textContent = 'Saved!';
    saveSettingsBtn.style.backgroundColor = '#2ecc71';
    setTimeout(() => {
        saveSettingsBtn.textContent = originalText;
        saveSettingsBtn.style.backgroundColor = '';
        settingsModal.classList.add('hidden');
    }, 1000);
});

// --- Chat Interface Logic ---

// Auto-grow textbox
chatInput.addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = (this.scrollHeight) + 'px';
    if (this.value.trim().length > 0) {
        sendBtn.disabled = false;
    } else {
        sendBtn.disabled = true;
    }
});

// Handle enter key (submit vs new line)
chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

sendBtn.addEventListener('click', sendMessage);

// Disabled by default
sendBtn.disabled = true;

// Configure marked.js to use highlight.js for markdown code blocks
if (typeof marked !== 'undefined') {
    marked.setOptions({
        highlight: function (code, lang) {
            if (typeof hljs !== 'undefined') {
                const language = hljs.getLanguage(lang) ? lang : 'plaintext';
                return hljs.highlight(code, { language }).value;
            }
            return code;
        }
    });
}

function addMessageToUI(message, isUser = false) {
    const msgDiv = document.createElement('div');
    msgDiv.classList.add('message');
    msgDiv.classList.add(isUser ? 'user-message' : 'ai-message');

    if (isUser) {
        msgDiv.textContent = message;
    } else {
        // Parse markdown nicely and sanitize against XSS
        if (typeof marked !== 'undefined' && typeof DOMPurify !== 'undefined') {
            const rawHTML = marked.parse(message);
            const cleanHTML = DOMPurify.sanitize(rawHTML);
            msgDiv.innerHTML = cleanHTML;
        } else {
            msgDiv.textContent = message;
        }
    }

    chatHistory.appendChild(msgDiv);
    chatHistory.scrollTo({
        top: chatHistory.scrollHeight,
        behavior: 'smooth'
    });
    return msgDiv;
}

function showTypingIndicator() {
    const div = document.createElement('div');
    div.classList.add('message', 'ai-message', 'typing-indicator');
    div.id = 'typing-indicator';
    div.innerHTML = '<span></span><span></span><span></span>';
    chatHistory.appendChild(div);
    chatHistory.scrollTo({
        top: chatHistory.scrollHeight,
        behavior: 'smooth'
    });
    return div;
}

function removeTypingIndicator() {
    const indicator = document.getElementById('typing-indicator');
    if (indicator) {
        indicator.remove();
    }
}

async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text) return;

    if (!apiKey) {
        addMessageToUI('⚠️ Please set your Gemini API key in Settings (gear icon) before chatting.', false);
        settingsModal.classList.remove('hidden');
        return;
    }

    // Clear input box
    chatInput.value = '';
    chatInput.style.height = 'auto'; // reset height
    sendBtn.disabled = true;

    // UI Update
    addMessageToUI(text, true);
    showTypingIndicator();

    // Construct local payload context
    chatContext.push({
        role: "user",
        parts: [{ text: text }]
    });

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: chatContext,
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 2048,
                }
            })
        });

        removeTypingIndicator();

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || 'Failed to connect to AI');
        }

        const data = await response.json();

        if (data.candidates && data.candidates[0].content && data.candidates[0].content.parts[0].text) {
            const aiMessageText = data.candidates[0].content.parts[0].text;

            // Add AI response to UI
            addMessageToUI(aiMessageText, false);

            // Update context array
            chatContext.push({
                role: "model",
                parts: [{ text: aiMessageText }]
            });
        }

    } catch (error) {
        removeTypingIndicator();
        console.error('Error in AI Assistant request:', error);

        // Handle gracefully
        if (error.message.includes('API key not valid') || error.message.includes('API_KEY_INVALID')) {
            addMessageToUI(`❌ Error: Invalid API key. Please check your settings and ensure it's copied correctly.`, false);
        } else {
            addMessageToUI(`❌ Error: ${error.message} - Please try again.`, false);
        }

        // Remove the failed user prompt so we don't break subsequent context chaining
        chatContext.pop();
    }
}

// --- Theme Toggle ---
const themeToggleBtn = document.getElementById('theme-toggle-btn');
(function initTheme() {
    const saved = localStorage.getItem('reader_theme');
    if (saved === 'light') {
        document.body.classList.add('light-theme');
        themeToggleBtn.querySelector('i').classList.replace('fa-moon', 'fa-sun');
    }
})();

themeToggleBtn.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('light-theme');
    const icon = themeToggleBtn.querySelector('i');
    icon.classList.replace(isLight ? 'fa-moon' : 'fa-sun', isLight ? 'fa-sun' : 'fa-moon');
    localStorage.setItem('reader_theme', isLight ? 'light' : 'dark');
});

// --- Chat History Persistence ---
function saveChatHistory() {
    const messages = [];
    chatHistory.querySelectorAll('.message').forEach(msg => {
        if (msg.classList.contains('system-message')) return;
        messages.push({
            html: msg.innerHTML,
            isUser: msg.classList.contains('user-message')
        });
    });
    localStorage.setItem('reader_chat_messages', JSON.stringify(messages));
    localStorage.setItem('reader_chat_context', JSON.stringify(chatContext));
}

function loadChatHistory() {
    try {
        const saved = localStorage.getItem('reader_chat_messages');
        const savedCtx = localStorage.getItem('reader_chat_context');
        if (saved) {
            JSON.parse(saved).forEach(msg => {
                const div = document.createElement('div');
                div.classList.add('message', msg.isUser ? 'user-message' : 'ai-message');
                div.innerHTML = DOMPurify.sanitize(msg.html);
                chatHistory.appendChild(div);
            });
            chatHistory.scrollTo({ top: chatHistory.scrollHeight });
        }
        if (savedCtx) {
            chatContext = JSON.parse(savedCtx);
        }
    } catch (e) {
        console.warn('Failed to load chat history:', e);
        localStorage.removeItem('reader_chat_messages');
        localStorage.removeItem('reader_chat_context');
    }
}

loadChatHistory();

// Patch addMessageToUI to persist chat
const _origAddMessage = addMessageToUI;
addMessageToUI = function (message, isUser) {
    const result = _origAddMessage(message, isUser);
    saveChatHistory();
    return result;
};

// --- Clear Chat ---
document.getElementById('clear-chat-btn').addEventListener('click', () => {
    chatHistory.querySelectorAll('.message:not(.system-message)').forEach(m => m.remove());
    chatContext = [
        { role: "user", parts: [{ text: "You are an intelligent AI assistant built into a document reader app. Help the user understand, summarize, translate, and interact with document text. Keep answers accurate and well-formatted." }] },
        { role: "model", parts: [{ text: "I'm ready to help! Paste text from your document or ask me anything." }] }
    ];
    localStorage.removeItem('reader_chat_messages');
    localStorage.removeItem('reader_chat_context');
});

// --- TOC Sidebar ---
function buildTOC(toc) {
    const tocList = document.getElementById('toc-list');
    tocList.innerHTML = '';
    function addItems(items, depth) {
        items.forEach(ch => {
            const a = document.createElement('a');
            a.classList.add('toc-item');
            if (depth > 0) a.classList.add('toc-subitem');
            a.textContent = ch.label.trim();
            a.href = '#';
            a.addEventListener('click', (e) => {
                e.preventDefault();
                if (rendition) rendition.display(ch.href);
                document.getElementById('toc-sidebar').classList.add('hidden');
            });
            tocList.appendChild(a);
            if (ch.subitems && ch.subitems.length) addItems(ch.subitems, depth + 1);
        });
    }
    addItems(toc, 0);
}

document.getElementById('epub-toc').addEventListener('click', () => {
    document.getElementById('toc-sidebar').classList.toggle('hidden');
});

document.getElementById('close-toc-btn').addEventListener('click', () => {
    document.getElementById('toc-sidebar').classList.add('hidden');
});

// --- Text Selection Popup ---
document.getElementById('ask-ai-btn').addEventListener('click', () => {
    if (selectedText) {
        chatInput.value = `Regarding this text from the document:\n\n"${selectedText}"\n\nPlease explain or summarize this.`;
        chatInput.dispatchEvent(new Event('input'));
        chatInput.focus();
        document.getElementById('selection-popup').classList.add('hidden');
        selectedText = '';
    }
});

document.addEventListener('click', (e) => {
    const popup = document.getElementById('selection-popup');
    if (popup.classList.contains('hidden')) return;
    // Only dismiss if clicking in the main document outside the popup
    if (!popup.contains(e.target) && !document.getElementById('epub-viewer').contains(e.target)) {
        popup.classList.add('hidden');
    }
});
