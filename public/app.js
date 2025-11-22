// Generate unique conversation ID
const conversationId = 'conv_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);

// DOM Elements
const micButton = document.getElementById('micButton');
const micHint = document.getElementById('micHint');
const statusText = document.getElementById('statusText');
const statusIndicator = document.getElementById('status');
const transcriptContent = document.getElementById('transcriptContent');
const newScenarioBtn = document.getElementById('newScenarioBtn');
const evaluateBtn = document.getElementById('evaluateBtn');
const evaluationModal = document.getElementById('evaluationModal');
const closeModal = document.getElementById('closeModal');
const evaluationContent = document.getElementById('evaluationContent');

// State
let isListening = false;
let isSpeaking = false;
let isFirstMessage = true;
let recognition = null;
let synthesis = window.speechSynthesis;

// Initialize Speech Recognition
function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        alert('הדפדפן שלך לא תומך בזיהוי דיבור. אנא השתמש ב-Chrome או Edge.');
        return null;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'he-IL';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
        isListening = true;
        updateStatus('מאזין...', 'listening');
        micButton.classList.add('active');
        micHint.textContent = 'מאזין - דבר עכשיו';
    };

    recognition.onresult = async (event) => {
        const transcript = event.results[0][0].transcript;
        console.log('זיהוי דיבור:', transcript);

        // Add dispatcher message to transcript
        addMessage('dispatcher', transcript);

        // Send to API and get response
        await sendMessageToBot(transcript);
    };

    recognition.onerror = (event) => {
        console.error('שגיאת זיהוי דיבור:', event.error);

        if (event.error === 'no-speech') {
            updateStatus('לא זוהה דיבור, נסה שוב', 'ready');
        } else if (event.error === 'not-allowed') {
            updateStatus('נא לאפשר גישה למיקרופון', 'error');
            alert('נא לאפשר גישה למיקרופון בהגדרות הדפדפן');
        } else {
            updateStatus('שגיאה בזיהוי דיבור', 'error');
        }

        stopListening();
    };

    recognition.onend = () => {
        stopListening();
    };

    return recognition;
}

// Start listening
function startListening() {
    if (!recognition) {
        recognition = initSpeechRecognition();
        if (!recognition) return;
    }

    if (isListening || isSpeaking) return;

    try {
        recognition.start();
    } catch (error) {
        console.error('Error starting recognition:', error);
    }
}

// Stop listening
function stopListening() {
    isListening = false;
    micButton.classList.remove('active');
    micHint.textContent = 'לחץ והחזק לדיבור';

    if (!isSpeaking) {
        updateStatus('מוכן', 'ready');
    }
}

// Send message to bot
async function sendMessageToBot(message) {
    try {
        updateStatus('מעבד...', 'processing');

        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                message,
                conversationId,
                isFirstMessage
            })
        });

        if (!response.ok) {
            throw new Error('שגיאה בתקשורת עם השרת');
        }

        const data = await response.json();

        isFirstMessage = false;

        // Add citizen response to transcript
        addMessage('citizen', data.response);

        // Speak the response
        await speakText(data.response);

    } catch (error) {
        console.error('Error:', error);
        updateStatus('שגיאה - נסה שוב', 'error');
        alert('שגיאה בתקשורת עם השרת. וודא שהשרת פועל.');
    }
}

// Text-to-Speech
function speakText(text) {
    return new Promise((resolve) => {
        if (isSpeaking) {
            synthesis.cancel();
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'he-IL';
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        utterance.onstart = () => {
            isSpeaking = true;
            updateStatus('האזרח מדבר...', 'speaking');
        };

        utterance.onend = () => {
            isSpeaking = false;
            updateStatus('מוכן', 'ready');
            resolve();
        };

        utterance.onerror = (event) => {
            console.error('Speech synthesis error:', event);
            isSpeaking = false;
            updateStatus('מוכן', 'ready');
            resolve();
        };

        synthesis.speak(utterance);
    });
}

// Add message to transcript
function addMessage(role, text) {
    // Remove placeholder if exists
    const placeholder = transcriptContent.querySelector('.placeholder');
    if (placeholder) {
        placeholder.remove();
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const label = document.createElement('div');
    label.className = 'message-label';
    label.textContent = role === 'dispatcher' ? '🎧 מוקדן:' : '🗣️ אזרח:';

    const textDiv = document.createElement('div');
    textDiv.className = 'message-text';
    textDiv.textContent = text;

    messageDiv.appendChild(label);
    messageDiv.appendChild(textDiv);

    transcriptContent.appendChild(messageDiv);

    // Scroll to bottom
    transcriptContent.scrollTop = transcriptContent.scrollHeight;
}

// Update status
function updateStatus(text, type = 'ready') {
    statusText.textContent = text;
    statusIndicator.className = 'status-indicator ' + type;
}

// New scenario
async function startNewScenario() {
    // Stop any ongoing speech
    if (isSpeaking) {
        synthesis.cancel();
        isSpeaking = false;
    }

    if (isListening && recognition) {
        recognition.stop();
    }

    // Clear conversation on server
    try {
        await fetch('/api/clear', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ conversationId })
        });
    } catch (error) {
        console.error('Error clearing conversation:', error);
    }

    // Reset UI
    transcriptContent.innerHTML = '<p class="placeholder">השיחה תופיע כאן...</p>';
    isFirstMessage = true;
    updateStatus('מוכן להתחלה', 'ready');

    // Start greeting automatically
    setTimeout(() => {
        addMessage('dispatcher', 'כבאות והצלה, שלום');
        sendMessageToBot('כבאות והצלה, שלום');
    }, 500);
}

// Evaluate conversation
async function evaluateConversation() {
    evaluationModal.classList.add('show');
    evaluationContent.innerHTML = '<div class="loading">מעריך את השיחה...</div>';

    try {
        const response = await fetch('/api/evaluate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ conversationId })
        });

        if (!response.ok) {
            throw new Error('שגיאה בהערכת השיחה');
        }

        const data = await response.json();

        // Format evaluation text
        const formattedEvaluation = formatEvaluation(data.evaluation);
        evaluationContent.innerHTML = `<div class="evaluation-content">${formattedEvaluation}</div>`;

    } catch (error) {
        console.error('Error:', error);
        evaluationContent.innerHTML = '<div class="error">שגיאה בהערכת השיחה. נסה שוב.</div>';
    }
}

// Format evaluation text
function formatEvaluation(text) {
    // Convert markdown-like formatting to HTML
    let formatted = text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n\n/g, '</p><p>')
        .replace(/\n/g, '<br>');

    return `<p>${formatted}</p>`;
}

// Event Listeners
micButton.addEventListener('mousedown', startListening);
micButton.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startListening();
});

newScenarioBtn.addEventListener('click', startNewScenario);
evaluateBtn.addEventListener('click', evaluateConversation);

closeModal.addEventListener('click', () => {
    evaluationModal.classList.remove('show');
});

evaluationModal.addEventListener('click', (e) => {
    if (e.target === evaluationModal) {
        evaluationModal.classList.remove('show');
    }
});

// Initialize
window.addEventListener('load', () => {
    updateStatus('מוכן להתחלה', 'ready');

    // Check browser support
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert('הדפדפן שלך לא תומך בזיהוי דיבור.\nאנא השתמש ב-Chrome, Edge, או Safari.');
        return;
    }

    if (!window.speechSynthesis) {
        alert('הדפדפן שלך לא תומך בסינתזת דיבור.');
        return;
    }

    // Auto-start first conversation
    setTimeout(() => {
        addMessage('dispatcher', 'כבאות והצלה, שלום');
        sendMessageToBot('כבאות והצלה, שלום');
    }, 1000);
});

// Handle page visibility
document.addEventListener('visibilitychange', () => {
    if (document.hidden && isSpeaking) {
        synthesis.cancel();
        isSpeaking = false;
    }
});
