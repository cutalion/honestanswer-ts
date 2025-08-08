import express, { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import { customAlphabet } from 'nanoid';
import {
  createAnswer,
  createQuestion,
  getQuestionByToken,
  listAnswers,
  Question
} from './db.js';
import expressLayouts from 'express-ejs-layouts';
import crypto from 'node:crypto';

const app = express();
const port = process.env.PORT ? Number(process.env.PORT) : 3000;

// view engine setup
const baseDir = path.resolve();
app.set('views', path.join(baseDir, 'views'));
app.set('view engine', 'ejs');
app.use(expressLayouts);
app.set('layout', 'layout');

app.use(express.static(path.join(baseDir, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Helpers similar to the Ruby app
const alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const nanoid = customAlphabet(alphabet, 12);

function readViewedTokens(req: Request): string[] {
  const raw = (req.cookies?.viewed_questions as string | undefined) ?? '';
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

function writeViewedTokens(res: Response, tokens: string[]): void {
  const value = tokens.join(',');
  const oneYearMs = 365 * 24 * 60 * 60 * 1000;
  res.cookie('viewed_questions', value, { maxAge: oneYearMs, httpOnly: false });
}

// Pseudonymous usernames per session via cookie, using old project's names list
const oldNames: string[] = [
  'Pongo','Roger','Anita','Perdita','Cruella de Vil','Tibbs','Colonel','Horace','Jasper',
  'Flik','Dot','Princess Atta','Hopper','Molt','P.T. Flea','The Queen','Heimlich',
  'Goofy','Max Goof','Pete','Peg','Pistol','Pete Junior','Chainsaw',
  'Abu','Aladdin','Genie','Princess Jasmine','Rajah','Magic Carpet','The Sultan',
  'Beast','Belle','Gaston','Maurice','Lumiere','Mrs. Potts','Cogsworth','Chip',
  'Chick Hicks','Lightning McQueen','Mack','Doc Hudson','Sally Carrera','The King',
  'Chicken Little','Buck "Ace" Cluck','Abby Mallard','Runt','Fish Out of Water','Foxy Loxy','Goosey Loosey','Kirby',
  'Cinderella','Lady Tremaine','Drizella','Anastasia','Fairy Godmother','Bruno','Major','Jaq','Octavius','Prince Charming','King of Duke',
  'Chip','Dale','Fat Cat','Gadget Hackwrench','Monterey Jack','Professor Norton Nimnul','Zipper the Fly',
  'Scrooge McDuck','Huey','Dewey','Louie','The Beagle Boys','Magica De Spell','Flintheart Glomgold','Launchpad McQuack','Webby Vanderquack','Mrs. Bentina Beakley','Duckworth the Butler',
  'Marlin','Coral','Nemo','Dory','Bruce','Anchor','Chum','Darla','Gill','Squirt','Crush','Nigel','The Dentist',
  'Zeus','Hercules','Hera','Hermes','Hades','Pain','Panic','Alcmene','Amphitryon','Pegasus','Phil','Megara','Nessus',
  'Mr. Incredible','Elastigirl','Dash','Violet','Jack-Jack','Frozone','Mirage','Edna','Bomb Voyage','Syndrome',
  'Akela','Bagheera','Baloo','Colonel Hathi','Mowgli','Kaa','King Louie','Shanti','Shere Khan',
  'Simba','Scar','Mufasa','Timon','Pumbaa','Nala','Rafiki','Zazu','Shenzi','Banzai','Ed','Sarabi','Sarafina','Kiara','Kovu','Zira','Nuka','Vitani','The "Unique Outsiders"','Ma','Uncle Max',
  'King Triton','Ariel','Flounder','Sebastian','Ariel\'s Sisters','Prince Eric','Urchin','Evil Manta',
  'Mickey Mouse','Minnie Mouse','Goofy','Pluto','Donald Duck','Daisy Duck',
  'Sully','Randall','Mike','Boo','Mr. Waternoose',
  'Peter Pan','Tinker Bell','John','Wendy','Captain Hook','The Crocodile','George Darling','The Lost Boys','Mary Darling','Michael','Nana','Smee','Tiger Lily','Lost boys',
  'Jiminy Cricket','Pinocchio','Geppetto','Figaro','Cleo','Foulfellow the Fox','Stromboli','Gideon the Cat','The Blue Fairy','Lampwick','Monstro','The Coachman',
  'Governor Ratcliffe','John Smith','Thomas','Pocahontas','Kocoum','Grandmother Willow','Chief Powhatan','Nakoma',
  'Alfredo Linguini','Colette','Emile','Remy',
  'King Richard','Prince John','Robin Hood','Little John','Sheriff of Nottingham','Friar Tuck','Maid Marian','Sir Hiss','Trigger','Nutsey','Skippy',
  'Aurora/Briar Rose','King Stefan','Queen Leah','Prince Philip','King Hubert','Fauna','Flora','Merryweather','Maleficent','Diablo the Raven',
  'Bashful','Doc','Dopey','Grumpy','Happy','The Magic Mirror','The Prince','Queen','Sleepy','Sneezy','Snow White',
  'Baloo','Kit Cloudkicker','Shere Khan','Louie','Don Karnage','Molly Cunningham','Rebecca Cunningham',
  'Kala','Kerchak','Tarzan','Tantor','Terkina (Terk)','Professor Archimedes Q. Porter','Mr. Clayton','Jane',
  'Al','Andy','Bullseye','Bo Peep','Buzz Lightyear','Ham','Jessie','Mr. Potatohead','Mrs. Potatohead','Rex','Sarge','Sid','Slinky','Stinky Pete, the prospector','Wheezy','Woody',
  'Winnie the Pooh','Piglet','Rabbit','Tigger','Eeyore','Kanga','Roo','Lumpy'
];

function ensureUserName(req: Request, res: Response): string {
  let name = req.cookies?.user_name as string | undefined;
  if (!name) {
    const pick = oldNames[Math.floor(Math.random() * oldNames.length)];
    name = pick;
    const oneYearMs = 365 * 24 * 60 * 60 * 1000;
    res.cookie('user_name', name, { maxAge: oneYearMs, httpOnly: false });
  }
  return name!;
}

function ensureUserId(req: Request, res: Response): string {
  let id = req.cookies?.user_id as string | undefined;
  if (!id) {
    // Old project used MD5 of random integer as id
    id = crypto.createHash('md5').update(String(Math.floor(Math.random() * 9_999_999_999_999))).digest('hex');
    const oneYearMs = 365 * 24 * 60 * 60 * 1000;
    res.cookie('user_id', id, { maxAge: oneYearMs, httpOnly: false });
  }
  return id!;
}

// Populate common template locals
app.use((req: Request, res: Response, next: NextFunction) => {
  const tokens = readViewedTokens(req);
  const recent: Array<Pick<Question, 'text' | 'token' | 'updatedAt' | 'authorName'>> = tokens
    .map(t => getQuestionByToken(t))
    .filter((q): q is Question => Boolean(q))
    .map(q => ({ text: q.text, token: q.token, updatedAt: q.updatedAt, authorName: q.authorName }));
  res.locals.recent = recent;
  res.locals.currentUserName = ensureUserName(req, res);
  res.locals.currentUserId = ensureUserId(req, res);
  // Gravatar-like avatar based on stable user id (md5), matching old app's approach
  res.locals.avatarUrl = (idOrName: string, size: number = 32) => {
    const hash = /^[a-f0-9]{32}$/i.test(idOrName)
      ? idOrName
      : crypto.createHash('md5').update(String(idOrName)).digest('hex');
    return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=identicon&r=PG`;
  };
  next();
});

// Homepage: ask form + recently viewed list
app.get('/', (req: Request, res: Response) => {
  res.render('home');
});

app.post('/questions', (req: Request, res: Response) => {
  const text = String(req.body?.question?.text ?? '').trim();
  if (!text) {
    return res.redirect('/');
  }
  const token = nanoid();
  const authorName = ensureUserName(req, res);
  const authorId = ensureUserId(req, res);
  const question = createQuestion(token, text, authorName, authorId);
  res.redirect(`/questions/${question.token}`);
});

// Show a question by token; also store in viewed cookies
app.get('/questions/:token', (req: Request<{ token: string }>, res: Response, next: NextFunction) => {
  const token = req.params.token;
  const question = getQuestionByToken(token);
  if (!question) return next();

  const answers = listAnswers(question.id);

  // store in cookie (unshift + uniq)
  const tokens = readViewedTokens(req);
  const nextTokens = [question.token, ...tokens.filter(t => t !== question.token)];
  writeViewedTokens(res, nextTokens);

  res.render('question', { question, answers });
});

// Create answer for a question
app.post('/questions/:token/answers', (req: Request<{ token: string }>, res: Response, next: NextFunction) => {
  const token = req.params.token;
  const text = String(req.body?.answer?.text ?? '').trim();
  const question = getQuestionByToken(token);
  if (!question) return next();

  if (text) {
    const authorName = ensureUserName(req, res);
    const authorId = ensureUserId(req, res);
    const answer = createAnswer(question.id, text, authorName, authorId);
    // Notify SSE subscribers for this question
    broadcastAnswer(question.token, {
      id: answer.id,
      text: answer.text,
      authorName: answer.authorName,
      authorId: answer.authorId,
      createdAt: answer.createdAt
    });
    // If client wants JSON (AJAX), respond without redirect
    const accept = req.headers['accept'] || '';
    if (typeof accept === 'string' && accept.includes('application/json')) {
      return res.json({ ok: true });
    }
  } else {
    const accept = req.headers['accept'] || '';
    if (typeof accept === 'string' && accept.includes('application/json')) {
      return res.status(422).json({ ok: false, error: 'Answer text required' });
    }
  }
  // Non-AJAX fallback keeps existing behavior
  res.redirect(`/questions/${question.token}`);
});

// Render Recently Viewed list with links and updatedAt
app.get('/recent', (req: Request, res: Response) => {
  // For simplicity, rendered in layout via partial on home
  res.redirect('/');
});

// --- Simple SSE broker per question token ---
type SSEClient = { id: number; res: Response };
const subscribers = new Map<string, Map<number, SSEClient>>();
let clientSeq = 0;

function broadcastAnswer(token: string, payload: unknown) {
  const group = subscribers.get(token);
  if (!group) return;
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const [, client] of group) {
    client.res.write(data);
  }
}

app.get('/questions/:token/stream', (req: Request<{ token: string }>, res: Response) => {
  const token = req.params.token;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write('\n');

  const id = ++clientSeq;
  let group = subscribers.get(token);
  if (!group) { group = new Map(); subscribers.set(token, group); }
  group.set(id, { id, res });

  req.on('close', () => {
    group?.delete(id);
    if (group && group.size === 0) subscribers.delete(token);
  });
});

// Basic 404 (must be last)
app.use((req, res) => {
  res.status(404).send('Not found');
});

app.listen(port, () => {
  console.log(`Honestanswer-ts listening on http://localhost:${port}`);
});
