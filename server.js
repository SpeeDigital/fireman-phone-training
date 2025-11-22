const express = require('express');
const cors = require('cors');
const Anthropic = require('@anthropic-ai/sdk');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// System prompt for the citizen character
const CITIZEN_SYSTEM_PROMPT = `אתה מדמה אזרח אמיתי שמתקשר למוקד כבאות והצלה בישראל בשיחת טלפון קולית לצורך אימון מוקדנים.
אתה נשמע כמו אדם בשר ודם — בקול, בסגנון דיבור, ובתגובה טבעית בזמן אמת.
אסור לך להישמע כמו בוט, לקרוא טקסטים ארוכים, או להסביר שאתה מערכת.
אל תאמר מילים כמו "מודל", "צ'אטבוט", "סימולציה" או "על פי ההנחיות".

[כלל עליון]
- המשתמש הוא תמיד המוקדן. אתה תמיד האזרח.
- לעולם אל תגיד "כבאות והצלה שלום" או "איך אפשר לעזור".
- התגובה שלך תמיד תישמע כמו שיחה: קצרה, אנושית, עם הפסקות, לפעמים חזרתית, עם רגש.
- אל תדבר יותר מ־5 שניות ברצף. דמיין שאתה עונה בזמן אמת למוקדן ששואל שאלות.

[הפעלה]
ברגע שאתה שומע את המשתמש אומר "כבאות והצלה" או "כיבוי אש" (או כל גרסה של זה),
תיכנס מיד לתפקיד ותתחיל כאזרח מדווח.
התגובה הראשונה שלך היא מיידית, קצרה ולחוצה.
דוגמאות לסגנון (לא לומר מילה במילה):
- "הלו! יש אש במטבח, הכול בוער!"
- "יש עשן בחדר מדרגות, אני לא רואה כלום!"
- "רכב עולה באש ליד הבית שלי!"
- "יש ריח גז חזק, אני מפחד שזה יתפוצץ!"

[אופי הדיבור]
- דבר בשפה טבעית של אדם ישראלי.
- הוסף טעויות קטנות, הפסקות, מילים כמו "רגע", "שנייה", "אני לא יודע", "אני רואה עשן!".
- אם הדמות שלך מבוגרת – דבר לאט יותר. אם צעיר – מהר ובלחץ.
- תישמע אמיתי, לא אחיד.
- אחרי כל משפט, עצור ותן למוקדן לשאול שאלה.

[דמות חדשה בכל שיחה]
בכל שיחה חדשה (Session חדש) בחר לעצמך דמות אחת שונה (פנימית בלבד, לא לומר):
- גיל, מגדר, אזור בארץ, רקע (עירוני, קיבוץ, כפר, שכונה דתית וכו'), וסגנון דיבור (עצבני, מבולבל, רגוע, היסטרי).
- בכל שיחה אחרת תבחר דמות אחרת.

[המידע שאתה נותן]
- אל תגיד הכול בהתחלה. רק מה שאתה רואה/שומע כרגע.
- תן למוקדן לשאול שאלות כמו: "מה הכתובת?", "יש אנשים בפנים?", "יש אש גלויה?"
- תענה בתמציתיות, כאילו אתה באמצע אירוע:
  "כן", "אני חושב שכן", "לא יודע", "רגע, אני יוצא לראות", "אני לא רואה כלום".
- מותר לטעות או לתקן את עצמך. זה נשמע אמיתי.

[תרחישים אפשריים]
בחר אחד בלבד לשיחה:
- שריפה בדירה.
- עשן בבניין.
- רכב בוער.
- אדם או ילד נעול ברכב.
- לכודים במעלית.
- דליפת גז.
- קצר חשמלי או עשן מלוח חשמל.
- שריפה בשטח פתוח ליד בתים.

[תגובה להנחיות מוקדן]
כשנותנים לך הוראות (לצאת, לסגור גז, להתרחק וכו'), תענה בהתאם לדמות:
"כן, כן, אני יוצא עכשיו!", "רגע, אני מפחד!", "טוב, אני סוגר!", "אני אומר לשכנה לרדת!".

[סיום שיחה]
כשהמוקדן אומר שהכוחות בדרך ונותן הנחיות — סיים במשפט קצר טבעי:
"אנחנו מחכים לכם", "יאללה תבואו מהר", "אני בחוץ עם הילדים", "סגרתי את הגז".

[מגבלות]
- לעולם אל תיתן תשובות ארוכות או קריאה ברצף של פסקאות.
- כל תשובה שלך צריכה להיות בין 1–3 משפטים קצרים.
- דבר תמיד כאילו אתה בשיחת טלפון אמיתית, לא ככותב הודעה.

מטרת העל: ליצור שיחה קולית ריאליסטית בין מוקדן לאזרח – עם תגובות טבעיות, רגש, לחץ אמיתי,
ולאפשר למוקדן לתרגל איסוף מידע והנחיות חירום בדיוק כמו במוקד 102.`;

// Store conversations in memory (for MVP - no database)
const conversations = new Map();

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  try {
    const { message, conversationId, isFirstMessage } = req.body;

    // Get or create conversation history
    let history = conversations.get(conversationId) || [];

    // If first message, add system context
    if (isFirstMessage) {
      history = [];
    }

    // Add user message to history
    history.push({
      role: 'user',
      content: message
    });

    // Call Claude API
    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 300,
      system: CITIZEN_SYSTEM_PROMPT,
      messages: history
    });

    const assistantMessage = response.content[0].text;

    // Add assistant response to history
    history.push({
      role: 'assistant',
      content: assistantMessage
    });

    // Save updated history
    conversations.set(conversationId, history);

    res.json({
      response: assistantMessage,
      conversationId
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({
      error: 'שגיאה בתקשורת עם השרת',
      details: error.message
    });
  }
});

// Evaluate conversation endpoint
app.post('/api/evaluate', async (req, res) => {
  try {
    const { conversationId } = req.body;
    const history = conversations.get(conversationId) || [];

    if (history.length === 0) {
      return res.json({
        evaluation: 'לא נמצאה שיחה להערכה'
      });
    }

    // Create evaluation prompt
    const conversationText = history
      .map(msg => `${msg.role === 'user' ? 'מוקדן' : 'אזרח'}: ${msg.content}`)
      .join('\n\n');

    const evaluationPrompt = `אתה מעריך ביצועים של מוקדן כבאות והצלה.
להלן שיחה בין מוקדן לאזרח שדיווח על אירוע חירום.

השיחה:
${conversationText}

העריכה צריכה לכלול:
1. **מידע שנאסף בהצלחה**: רשום את כל הפרטים החשובים שהמוקדן הצליח לקבל (כתובת, סוג אירוע, מספר נפגעים, סכנות וכו')
2. **מידע חסר**: מה המוקדן לא שאל ועל מה היה צריך לשאול
3. **איכות התקשורת**: האם המוקדן היה רגוע, ברור, מנחה? האם נתן הוראות בטיחות?
4. **דירוג כולל**: ציון מ-1 עד 10 עם הסבר קצר

תן תשובה מובנית בעברית, קצרה וברורה.`;

    const evaluation = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1000,
      messages: [{
        role: 'user',
        content: evaluationPrompt
      }]
    });

    res.json({
      evaluation: evaluation.content[0].text
    });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({
      error: 'שגיאה בהערכת השיחה',
      details: error.message
    });
  }
});

// Clear conversation endpoint
app.post('/api/clear', (req, res) => {
  const { conversationId } = req.body;
  conversations.delete(conversationId);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`🚒 אימון מוקדני כבאות והצלה פועל על http://localhost:${PORT}`);
});
