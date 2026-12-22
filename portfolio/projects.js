// The one file to edit when a project is added or changes. See README.md.
window.PROJECTS = [
  {
    id: 'rpl',
    name: 'River Poker Lab',
    tagline: 'כלי פוקר ללמידה, למעקב ולניהול משחק ביתי',
    description: 'ריפו אחד עם כמה מוצרים עצמאיים שחולקים תשתית משותפת. בליבה מנוע חישוב: אקוויטי בספירה מלאה או בדגימת Monte Carlo, אסטרטגיית ריבר מבוססת CFR עם מדידת exploitability ומחשבון ICM לטורנירים.',
    tech: ['React', 'TypeScript', 'Node.js', 'Express', 'MongoDB', 'Vite'],
    accent: '#5d8a2f',
    links: [{ label: 'קוד ב-GitHub', url: 'https://github.com/OfirKadosh/RiverPokerLab' }],
    products: [
      {
        name: 'River Solver', status: 'live', statusText: 'באוויר · בטא', image: 'img/solver.jpg',
        description: 'אקוויטי, ICM, טווחים, פתרון אסטרטגיות ותרגול החלטות בריבר.',
        url: 'https://river-poker-lab.onrender.com'
      },
      {
        name: 'River Calculator', status: 'live', statusText: 'באוויר', image: 'img/calculator.jpg',
        description: 'טווחי push/fold לטורנירים, חינם ובלי הרשמה. כל החישוב רץ בדפדפן.',
        url: 'https://river-calculator.onrender.com'
      },
      {
        name: 'River Bankroll', status: 'dev', statusText: 'בפיתוח', image: 'img/bankroll.jpg',
        description: 'יומן בנקרול פרטי: תוצאות, הפקדות ומשיכות, יתרה וגרפים.'
      },
      {
        name: 'River Home Cash', status: 'dev', statusText: 'בפיתוח', image: 'img/home-cash.jpg',
        description: 'ניהול משחק קאש ביתי: כניסות, ריבאיים, יציאות וחישוב מי מעביר למי.'
      },
      {
        name: 'River Tournaments', status: 'dev', statusText: 'בפיתוח · דמו', image: 'img/tournaments.jpg',
        description: 'ניהול טורנירים למועדון, בעברית: הרשמה והושבה, שעון בליינדים, עמדות פלור, קופה ודילר, תצוגת קהל ופרסים.'
      }
    ]
  },
  {
    id: 'touchline',
    name: 'Touchline Career',
    tagline: 'משחק ניהול כדורגל לנייד, שעובד גם בלי אינטרנט',
    description: 'קריירת מאמן לשחקן יחיד: בחירת מועדון, הרכב וטקטיקה, משחק חי במגרש דו-ממדי, שוק העברות, עונות עם עליות וירידות וגביעים אירופיים. האפליקציה ניתנת להתקנה (PWA) והשמירה נשארת במכשיר.',
    status: 'dev', statusText: 'אלפא · בפיתוח',
    tech: ['React', 'TypeScript', 'Vite', 'PWA'],
    accent: '#2f8f5b',
    images: [
      { src: 'img/touchline-match.jpg', alt: 'משחק חי במגרש דו-ממדי ב-Touchline Career' },
      { src: 'img/touchline-lineup.jpg', alt: 'בחירת הרכב ומערך לפני משחק' }
    ],
    links: []
  },
  {
    id: 'beyachad',
    name: 'ביחד',
    tagline: 'תכנון חתונה לשני בני זוג, בעברית',
    description: 'מרחב פרטי משותף לזוג: ספירה לאחור, משימות, תקציב ותשלומים, ספקים, מוזמנים, פגישות ומסמכים. הנתונים מסונכרנים בין שני החשבונות ומוגנים בהרשאות ברמת השורה (RLS).',
    status: 'live', statusText: 'באוויר',
    tech: ['Expo', 'React Native', 'TypeScript', 'Supabase', 'PostgreSQL'],
    accent: '#6a4fb3',
    images: [{ src: 'img/beyachad.jpg', alt: 'מסך הבית של ביחד עם ספירה לאחור לחתונה' }],
    links: [
      { label: 'כניסה לאפליקציה', url: 'https://beyachad-ew9f.onrender.com' },
      { label: 'קוד ב-GitHub', url: 'https://github.com/OfirKadosh/Beyachad' }
    ]
  },
  {
    id: 'more',
    name: 'פרויקטים נוספים',
    tagline: 'עבודות מוקדמות יותר',
    accent: '#56607a',
    products: [
      {
        name: 'SocialSphere',
        description: 'רשת חברתית, פרויקט הגמר במכללת INT: משתמשים, פוסטים ופיד דינמי, בעבודת צוות. React, Node.js, Express, MongoDB.',
        repo: 'https://github.com/gregoryb79/SocialSphere'
      },
      {
        name: 'Work Scheduler',
        description: 'ניהול משמרות: התחברות משתמשים, ושיבוץ ועריכה של משמרות בהרשאת מנהל. TypeScript, Express, MongoDB.',
        repo: 'https://github.com/OfirKadosh/work-scheduler'
      }
    ]
  }
];
