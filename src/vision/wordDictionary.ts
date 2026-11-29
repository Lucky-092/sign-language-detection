const COMMON_WORDS: readonly string[] = [
  'ABOUT', 'AFTER', 'AGAIN', 'ALL', 'ALSO', 'ALWAYS', 'AND', 'ANOTHER', 'ANSWER', 'ANY',
  'ARE', 'AROUND', 'ASK', 'AWESOME', 'BACK', 'BAD', 'BECAUSE', 'BEFORE', 'BEGIN', 'BEST',
  'BETTER', 'BIG', 'BOOK', 'BOTH', 'BRING', 'BROTHER', 'BUSY', 'BUY', 'BYE', 'CALL',
  'CAN', 'CAR', 'CARE', 'CHANGE', 'CHECK', 'CHILD', 'CITY', 'CLASS', 'CLEAN', 'CLOSE',
  'COFFEE', 'COLD', 'COME', 'COMPUTER', 'COOL', 'COULD', 'CREATE', 'DAY', 'DEAF', 'DID',
  'DIFFERENT', 'DINNER', 'DO', 'DOCTOR', 'DOG', 'DONE', 'DOOR', 'DOWN', 'DRINK', 'DRIVE',
  'EACH', 'EARLY', 'EASY', 'EAT', 'EMAIL', 'END', 'ENGLISH', 'ENOUGH', 'EVENING', 'EVERY',
  'EXCUSE', 'FAMILY', 'FAR', 'FAST', 'FATHER', 'FEEL', 'FEW', 'FIND', 'FINE', 'FINISH',
  'FIRST', 'FOOD', 'FOR', 'FORGET', 'FREE', 'FRIEND', 'FROM', 'FULL', 'FUN', 'FUTURE',
  'GAME', 'GET', 'GIVE', 'GLAD', 'GO', 'GOING', 'GOOD', 'GOODBYE', 'GREAT', 'GREEN',
  'GROUP', 'GROW', 'HAND', 'HAPPY', 'HARD', 'HAVE', 'HE', 'HEAD', 'HEAR', 'HELLO',
  'HELP', 'HER', 'HERE', 'HEY', 'HI', 'HIGH', 'HIM', 'HIS', 'HOME', 'HOPE',
  'HOT', 'HOUR', 'HOUSE', 'HOW', 'HUNGRY', 'HURT', 'IDEA', 'IF', 'IMPORTANT', 'IN',
  'INSIDE', 'INTERESTING', 'INTO', 'IS', 'IT', 'JOB', 'JOIN', 'JUST', 'KEEP', 'KIND',
  'KNOW', 'LANGUAGE', 'LATE', 'LATER', 'LEARN', 'LEAVE', 'LEFT', 'LESS', 'LET', 'LETTER',
  'LIFE', 'LIGHT', 'LIKE', 'LINE', 'LISTEN', 'LITTLE', 'LIVE', 'LONG', 'LOOK', 'LOT',
  'LOVE', 'LUNCH', 'MAKE', 'MAN', 'MANY', 'MAY', 'MAYBE', 'ME', 'MEAN', 'MEET',
  'MESSAGE', 'MIND', 'MINUTE', 'MISS', 'MOM', 'MONEY', 'MONTH', 'MORE', 'MORNING', 'MOST',
  'MOTHER', 'MOVE', 'MOVIE', 'MUCH', 'MUSIC', 'MUST', 'MY', 'NAME', 'NEAR', 'NEED',
  'NEVER', 'NEW', 'NEXT', 'NICE', 'NIGHT', 'NO', 'NOT', 'NOTHING', 'NOW', 'NUMBER',
  'OF', 'OFF', 'OFFICE', 'OFTEN', 'OKAY', 'OLD', 'ON', 'ONCE', 'ONE', 'ONLY',
  'OPEN', 'OR', 'ORDER', 'OTHER', 'OUR', 'OUT', 'OUTSIDE', 'OVER', 'OWN', 'PAGE',
  'PAPER', 'PARENT', 'PART', 'PARTY', 'PASS', 'PAY', 'PEACE', 'PEOPLE', 'PERFECT', 'PERSON',
  'PHONE', 'PHOTO', 'PICTURE', 'PLACE', 'PLAN', 'PLAY', 'PLEASE', 'POINT', 'POSSIBLE', 'PRACTICE',
  'PRETTY', 'PROBLEM', 'PROJECT', 'PUT', 'QUESTION', 'QUICK', 'QUIET', 'RAIN', 'READ', 'READY',
  'REAL', 'REALLY', 'REASON', 'RED', 'REMEMBER', 'REST', 'RIGHT', 'ROOM', 'RUN', 'SAD',
  'SAFE', 'SAME', 'SAY', 'SCHOOL', 'SECOND', 'SEE', 'SEEM', 'SEND', 'SENSE', 'SENTENCE',
  'SET', 'SHARE', 'SHE', 'SHORT', 'SHOULD', 'SHOW', 'SICK', 'SIDE', 'SIGN', 'SIMPLE',
  'SINCE', 'SISTER', 'SIT', 'SLEEP', 'SLOW', 'SMALL', 'SMILE', 'SO', 'SOME', 'SOMEONE',
  'SOMETHING', 'SOMETIMES', 'SOON', 'SORRY', 'SOUND', 'SPEAK', 'SPECIAL', 'SPELL', 'START', 'STAY',
  'STILL', 'STOP', 'STORE', 'STORY', 'STREET', 'STRONG', 'STUDENT', 'STUDY', 'SURE', 'SWEET',
  'SYSTEM', 'TABLE', 'TAKE', 'TALK', 'TEA', 'TEACH', 'TEACHER', 'TEAM', 'TELL', 'TEST',
  'TEXT', 'THAN', 'THANK', 'THANKS', 'THAT', 'THE', 'THEIR', 'THEM', 'THEN', 'THERE',
  'THESE', 'THEY', 'THING', 'THINK', 'THIS', 'THOSE', 'THOUGHT', 'THREE', 'THROUGH', 'TIME',
  'TIRED', 'TO', 'TODAY', 'TOGETHER', 'TOMORROW', 'TONIGHT', 'TOO', 'TOP', 'TOUCH', 'TOWN',
  'TRAIN', 'TRAVEL', 'TRY', 'TURN', 'TWO', 'UNDER', 'UNDERSTAND', 'UNTIL', 'UP', 'US',
  'USE', 'USUALLY', 'VERY', 'VIDEO', 'VISION', 'VISIT', 'VOICE', 'WAIT', 'WAKE', 'WALK',
  'WANT', 'WARM', 'WATCH', 'WATER', 'WAY', 'WE', 'WEATHER', 'WEEK', 'WELCOME', 'WELL',
  'WHAT', 'WHEN', 'WHERE', 'WHICH', 'WHILE', 'WHITE', 'WHO', 'WHY', 'WILL', 'WIN',
  'WINDOW', 'WITH', 'WITHOUT', 'WOMAN', 'WONDERFUL', 'WORD', 'WORK', 'WORLD', 'WORRY', 'WOULD',
  'WRITE', 'WRONG', 'YEAR', 'YES', 'YESTERDAY', 'YET', 'YOU', 'YOUNG', 'YOUR', 'ZERO',
];

export function getWordSuggestions(prefix: string, limit = 6): string[] {
  const clean = prefix.trim().toUpperCase();
  if (!clean) return [];

  const exactMatches: string[] = [];
  const startsWithMatches: string[] = [];

  for (const word of COMMON_WORDS) {
    if (word === clean) {
      exactMatches.push(word);
    } else if (word.startsWith(clean)) {
      startsWithMatches.push(word);
    }
  }

  return [...exactMatches, ...startsWithMatches].slice(0, limit);
}
