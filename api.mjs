import { courses, demoPeople, questionnaires } from './seed.mjs';

export const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new RequestError(status, message); };
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
async function passwordHash(password, salt = random()) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 600000 }, key, 256);
  return salt + ':' + hex(bits);
}
function sameHash(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}
const clean = (value, max = 200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const profiles = ['qualifications', 'experience', 'interests', 'skills', 'certificates'];
const roles = ['Trainee', 'Trainer', 'Admin'];
const kinds = ['Announcement', 'Notification', 'Achievement', 'New content'];
const fileTypes = new Set(['application/pdf', 'text/plain', 'video/mp4', 'video/webm',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']);
const publicUser = user => user && ({ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status, ...(user.google_subject && { googleConnected: true }), profile: JSON.parse(user.profile) });
const cookieName = 'capacity_session';
const week = 7 * 24 * 60 * 60;

export async function initialize(db, options) {
  if (options.demo) {
    for (const [name, email, role, profile, status = 'Approved'] of demoPeople) {
      await db.run('INSERT OR IGNORE INTO users(name,email,role,status,profile) VALUES(?,?,?,?,?)', name, email, role, status, JSON.stringify(profile));
    }
    for (const course of courses) {
      const owner = await db.one('SELECT id FROM users WHERE name = ?', course.trainer);
      await db.run('INSERT OR IGNORE INTO courses VALUES (?,?,?,?,?,?,?,?,?)', course.id, course.title, course.category, course.trainer, owner.id, course.theme, course.duration, course.description, JSON.stringify(course.lessons));
    }
    for (const [index, quiz] of questionnaires.entries()) {
      await db.run('INSERT OR IGNORE INTO questionnaires VALUES (?,?,(SELECT owner FROM courses WHERE id = ?),?,?,?)', index + 1, quiz.course, quiz.course, quiz.title, quiz.deadline, JSON.stringify(quiz.questions));
    }
    const trainee = await db.one('SELECT id FROM users WHERE email = ?', demoPeople[0][1]);
    await db.run("INSERT OR IGNORE INTO enrollments(user_id,course_id,progress) VALUES (?,1,'[0]'),(?,2,'[]')", trainee.id, trainee.id);
    await db.run("INSERT OR IGNORE INTO announcements(id,kind,title,body,created) VALUES (1,'Announcement','December learning calendar','Explore this month’s courses and set aside time to learn with your team.','2026-12-02'),(2,'New content','Data Literacy materials added','Read the quick guide in the trainer library before starting the course.','2026-11-28'),(3,'Achievement','Facilitation cohort graduates','Congratulations to everyone who completed the Facilitation Essentials cohort.','2026-11-24')");
    const guide = new Blob(['Data Literacy: A Quick Guide\n\nDefine the decision and the population before collecting data. Check missing values, document the denominator, and select a chart that fits the question. For comparisons use bars. For trends use lines.'], { type: 'text/plain' });
    const resource = await db.one('SELECT id FROM resources WHERE id = ?', 'data-literacy-guide');
    if (!resource) {
      await options.files.put('data-literacy-guide', guide);
      await db.run('INSERT OR IGNORE INTO resources(id,owner,course_id,title,kind,filename,mime,size) VALUES (?,(SELECT owner FROM courses WHERE id=2),2,?,?,?,?,?)',
        'data-literacy-guide', 'Data Literacy Quick Guide', 'Study material', 'data-literacy-guide.txt', 'text/plain', guide.size);
    }
  }
  if (options.adminEmail && options.adminPassword) {
    const email = options.adminEmail.trim().toLowerCase();
    const admin = await db.one('SELECT id FROM users WHERE email = ?', email);
    if (!admin) await db.run("INSERT OR IGNORE INTO users(name,email,password,role,status) VALUES (?,?,?,'Admin','Approved')", 'Workspace Admin', email, await (options.hashPassword || passwordHash)(options.adminPassword));
  }
}

export async function handle(request, options) {
  const { db, demo, files, google } = options;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const post = method === 'POST';
  const cookie = (value, age) => cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (url.protocol === 'https:' ? '; Secure' : '');
  const boundedBody = max => {
    if (Number(request.headers.get('content-length')) > max) fail(413, 'The submitted form is too large.');
    if (!request.body) return null;
    let bytes = 0;
    return request.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > max) fail(413, 'The submitted form is too large.');
        controller.enqueue(chunk);
      }
    }));
  };
  const read = async () => {
    const source = await new Response(boundedBody(220000)).text();
    try { const payload = JSON.parse(source); if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error(); return payload; }
    catch { fail(400, 'The form data could not be read.'); }
  };
  const sessionCookie = request.headers.get('cookie')?.match(/(?:^|;\s*)capacity_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  try {
    if (!['GET', 'POST'].includes(method)) fail(405, 'Method unavailable.');
    if (post && request.headers.get('origin') !== url.origin) fail(403, 'The request must come from Capacity Connect.');
    let user = sessionCookie && await db.one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expiry > ?', await digest(sessionCookie), Date.now());
    const startSession = async (account, fromGoogle = false) => {
      if (sessionCookie) await db.run('DELETE FROM sessions WHERE token = ?', await digest(sessionCookie));
      await db.run('DELETE FROM sessions WHERE expiry <= ?', Date.now());
      const token = random();
      await db.run('INSERT INTO sessions VALUES (?,?,?)', await digest(token), account.id, Date.now() + week * 1000);
      if (fromGoogle) {
        const headers = new Headers({ Location: '/#overview', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
        headers.append('Set-Cookie', cookie(token, week));
        headers.append('Set-Cookie', google.clearCookie);
        return new Response(null, { status: 303, headers });
      }
      return json({ user: publicUser(account), demo, ...(google?.origin === url.origin && await google.available() && { google: true }) }, 200, { 'Set-Cookie': cookie(token, week) });
    };
    const googleEnabled = google?.origin === url.origin;
    if (path === '/api/session' && !post) return json({ user: publicUser(user) || null, demo, ...(googleEnabled && await google.available() && { google: true }) });
    if (path === '/api/auth/google' || path === '/api/auth/google/callback') {
      if (!googleEnabled) fail(404, 'Google sign-in is not available.');
      const redirect = (location, setCookie = google.clearCookie) => new Response(null, { status: 303,
        headers: { Location: location, 'Set-Cookie': setCookie, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
      if (path === '/api/auth/google' && post) {
        const form = new URLSearchParams(await new Response(boundedBody(512)).text());
        const mode = form.get('mode');
        if (!['login', 'link'].includes(mode)) fail(400, 'Choose a Google sign-in action.');
        if (mode === 'link' && user?.status !== 'Approved') fail(401, 'Sign in before connecting Google.');
        if (!await google.available()) return redirect('/?google=failed');
        const auth = await google.begin(mode, sessionCookie);
        return redirect(auth.location, auth.cookie);
      }
      if (path !== '/api/auth/google/callback' || post) fail(405, 'Method unavailable.');
      try {
        const identity = await google.complete(request, sessionCookie);
        if (!identity) return redirect('/?google=failed');
        const { subject, email, mode, name } = identity;
        const linked = await db.one('SELECT * FROM users WHERE google_subject=?', subject);
        if (mode === 'link') {
          if (user?.status !== 'Approved' || user.email !== email || (linked && linked.id !== user.id)) {
            return redirect('/?google=mismatch#profile');
          }
          const updated = await db.run("UPDATE users SET google_subject=? WHERE id=? AND email=? AND status='Approved' AND (google_subject IS NULL OR google_subject=?)", subject, user.id, email, subject);
          return redirect(updated.changes ? '/?google=linked#profile' : '/?google=mismatch#profile');
        }
        if (linked) {
          if (linked.email !== email) return redirect('/?google=failed');
          return linked.status === 'Approved' ? await startSession(linked, true) : redirect('/?google=pending');
        }
        if (await db.one('SELECT id FROM users WHERE email = ?', email)) return redirect('/?google=link_required');
        await db.run("INSERT INTO users(name,email,role,google_subject) VALUES (?,?,'Trainee',?) ON CONFLICT DO NOTHING", name, email, subject);
        const created = await db.one('SELECT * FROM users WHERE google_subject=?', subject);
        return redirect(created?.email === email ? '/?google=pending' : '/?google=link_required');
      } catch (error) {
        console.error('Google sign-in failed:', error.name, error.code || '');
        return redirect('/?google=failed');
      }
    }
    if (path === '/api/demo' && post && demo) {
      const body = await read();
      const person = demoPeople.find(p => p[2] === body.role && p[4] !== 'Pending');
      if (!person) fail(400, 'Choose a demo role.');
      const account = await db.one('SELECT * FROM users WHERE email = ?', person[1]);
      if (!account || account.role !== person[2] || account.status !== 'Approved') fail(403, 'This demo account is unavailable.');
      return startSession(account);
    }
    if (path === '/api/logout' && post) {
      if (sessionCookie) await db.run('DELETE FROM sessions WHERE token = ?', await digest(sessionCookie));
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    }
    if ((path === '/api/signup' || path === '/api/login') && post) {
      const body = await read();
      const email = clean(body.email, 254).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length > 128 || !password) fail(400, 'Enter a valid email and password.');
      const rateKey = path + ':' + (options.client || 'local') + ':' + email;
      const now = Date.now();
      const limited = await db.one('SELECT count, until FROM login_limits WHERE key=?', rateKey);
      if (limited && limited.until > now && limited.count >= 8) fail(429, 'Too many attempts. Try again in 15 minutes.');
      await db.run('DELETE FROM login_limits WHERE until <= ?', now);
      await db.run('INSERT INTO login_limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1', rateKey, now + 900000);
      if (path === '/api/signup') {
        const name = clean(body.name, 80);
        if (!name || password.length < 12 || !roles.slice(0, 2).includes(body.role)) fail(400, 'Enter a name, choose a role, and use at least 12 password characters.');
        if (await db.one('SELECT id FROM users WHERE email = ?', email)) fail(409, 'An account already exists for this email.');
        try {
          await db.run('INSERT INTO users(name,email,password,role) VALUES (?,?,?,?)', name, email, await (options.hashPassword || passwordHash)(password), body.role);
        } catch (error) {
          if (await db.one('SELECT id FROM users WHERE email = ?', email)) fail(409, 'An account already exists for this email.');
          throw error;
        }
        await db.run('DELETE FROM login_limits WHERE key=?', rateKey);
        return json({ pending: true }, 201);
      }
      const account = await db.one('SELECT * FROM users WHERE email = ?', email);
      const valid = options.verifyPassword
        ? await options.verifyPassword(password, account?.password)
        : sameHash(await passwordHash(password, account?.password?.split(':')[0] || 'invalid-account'), account?.password || '');
      if (!account?.password || !valid || (body.role !== undefined && body.role !== account.role)) {
        fail(401, 'Email, password, or selected role is incorrect.');
      }
      await db.run('DELETE FROM login_limits WHERE key=?', rateKey);
      if (account.status !== 'Approved') fail(403, 'Your account is awaiting approval or has been suspended.');
      return startSession(account);
    }
    if (!user) fail(401, 'Sign in to continue.');
    if (user.status !== 'Approved') fail(403, 'Your account is awaiting approval or has been suspended.');
    const allow = (...permitted) => { if (!permitted.includes(user.role)) fail(403, 'Your role cannot perform this action.'); };
    const findCourse = async (id, owns = false) => {
      const course = await db.one('SELECT * FROM courses WHERE id = ?', Number(id));
      if (!course) fail(404, 'Course not found.');
      if (owns && course.owner !== user.id) fail(403, 'Choose a course you manage.');
      return course;
    };
    const enrollment = async id => {
      const record = await db.one('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', user.id, Number(id));
      if (!record) fail(403, 'Enroll in this course to continue.');
      return record;
    };

    if (path === '/api/workspace' && !post) {
      const [allCourses, enrolled, quizzes, announcements, resources] = await Promise.all([
        db.all('SELECT * FROM courses ORDER BY id'),
        db.all('SELECT * FROM enrollments WHERE user_id = ?', user.id),
        db.all('SELECT q.id,q.course_id,q.owner,q.title,q.deadline,c.category,c.title AS course,a.score,a.total FROM questionnaires q JOIN courses c ON c.id=q.course_id LEFT JOIN attempts a ON a.quiz_id=q.id AND a.user_id=? ORDER BY q.deadline', user.id),
        db.all('SELECT * FROM announcements ORDER BY created DESC,id DESC'),
        db.all('SELECT r.*,u.name AS trainer,c.title AS course FROM resources r LEFT JOIN users u ON r.owner=u.id LEFT JOIN courses c ON c.id=r.course_id ORDER BY r.created DESC')
      ]);
      const canSee = entry => user.role !== 'Trainer' || entry.owner === user.id;
      const result = {
        user: publicUser(user), courses: allCourses.filter(canSee).map(course => {
          const record = enrolled.find(item => item.course_id === course.id);
          const lessons = JSON.parse(course.lessons);
          return { ...course, lessons: lessons.map(([title, content]) => [title, record || course.owner === user.id || user.role === 'Admin' ? content : null]),
            progress: record ? JSON.parse(record.progress) : [], enrolled: !!record, completed: record?.completed || null };
        }), quizzes: quizzes.filter(canSee), announcements, resources: resources.filter(canSee)
      };
      if (user.role === 'Trainer' || user.role === 'Admin') {
        const owner = user.role === 'Trainer' ? user.id : null;
        const [participation, scores, feedback] = await Promise.all([
          db.all('SELECT u.name,c.title,e.completed,e.progress,c.lessons FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE (? IS NULL OR c.owner=?) ORDER BY e.enrolled DESC', owner, owner),
          db.all('SELECT u.name,q.title,a.score,a.total,a.submitted FROM attempts a JOIN users u ON u.id=a.user_id JOIN questionnaires q ON q.id=a.quiz_id WHERE (? IS NULL OR q.owner=?) ORDER BY a.submitted DESC', owner, owner),
          db.all('SELECT c.title,f.rating,f.comment,f.created FROM feedback f JOIN courses c ON c.id=f.course_id WHERE (? IS NULL OR c.owner=?) ORDER BY f.created DESC', owner, owner)
        ]);
        Object.assign(result, { participation: participation.map(({ lessons, progress, ...row }) => ({ ...row, progress: JSON.parse(progress).length, lessonCount: JSON.parse(lessons).length })), scores, feedback });
      }
      if (user.role === 'Admin') {
        const allUsers = await db.all('SELECT id,name,email,role,status,profile,created FROM users ORDER BY id');
        result.users = allUsers.map(item => ({ ...item, profile: JSON.parse(item.profile) }));
      }
      return json(result);
    }

    if (path.startsWith('/api/download/') && !post) {
      const resource = await db.one('SELECT * FROM resources WHERE id=?', path.split('/').at(-1));
      if (!resource || (user.role === 'Trainer' && resource.owner !== user.id)) fail(404, 'Resource not found.');
      const body = await files.get(resource.id, resource.size);
      if (!body) fail(404, 'Resource file not found.');
      const disposition = url.searchParams.get('inline') === '1' && resource.mime.startsWith('video/') ? 'inline' : 'attachment';
      return new Response(body, { headers: { 'Content-Type': resource.mime, 'Content-Disposition': disposition + "; filename*=UTF-8''" + encodeURIComponent(resource.filename), 'Cache-Control': 'private, no-store', 'Content-Length': String(resource.size) } });
    }
    const quizMatch = path.match(/^\/api\/quiz\/(\d+)$/);
    if (quizMatch) {
      allow('Trainee');
      const quiz = await db.one('SELECT * FROM questionnaires WHERE id=?', Number(quizMatch[1]));
      if (!quiz) fail(404, 'Assessment not found.');
      await enrollment(quiz.course_id);
      if (Date.parse(quiz.deadline) <= Date.now()) fail(409, 'The assessment deadline has passed.');
      if (await db.one('SELECT quiz_id FROM attempts WHERE quiz_id=? AND user_id=?', quiz.id, user.id)) fail(409, 'You have already submitted this assessment.');
      const questions = JSON.parse(quiz.questions);
      if (!post) return json({ title: quiz.title, deadline: quiz.deadline, questions: questions.map(({ prompt, options }) => ({ prompt, options })) });
      const { answers } = await read();
      if (!Array.isArray(answers) || answers.length !== questions.length || answers.some((answer, i) => !Number.isInteger(answer) || answer < 0 || answer >= questions[i].options.length)) fail(400, 'Answer each question before submitting.');
      const score = answers.filter((answer, i) => answer === questions[i].correct).length;
      const saved = await db.run('INSERT OR IGNORE INTO attempts(quiz_id,user_id,score,total) VALUES (?,?,?,?)', quiz.id, user.id, score, questions.length);
      if (!saved.changes) fail(409, 'You have already submitted this assessment.');
      return json({ score, total: questions.length });
    }
    if (!post) fail(404, 'Page not found.');
    if (path === '/api/upload') {
      allow('Trainer');
      if (Number(request.headers.get('content-length')) > 26_500_000) fail(413, 'Choose a file smaller than 25 MB.');
      const form = await new Response(boundedBody(26_500_000), {
        headers: { 'Content-Type': request.headers.get('content-type') || '' }
      }).formData().catch(error => {
        if (error instanceof RequestError) throw error;
        fail(400, 'The uploaded form could not be read.');
      });
      const file = form.get('file'), title = clean(form.get('title')), kind = form.get('kind');
      if (!(file instanceof File) || !file.size || file.size > 25 * 1024 * 1024 || !fileTypes.has(file.type)) fail(400, 'Upload a PDF, PPT, PPTX, TXT, MP4, or WebM file up to 25 MB.');
      const accepted = kind === 'Recorded lecture' ? file.type.startsWith('video/') :
        kind === 'Presentation' ? file.type.includes('powerpoint') || file.type.includes('presentation') || file.type === 'application/pdf' :
        kind === 'Study material' && ['application/pdf', 'text/plain'].includes(file.type);
      if (!title || !accepted) fail(400, 'Add a title and choose the appropriate resource type.');
      const course = form.get('course') ? await findCourse(form.get('course'), true) : null;
      const id = crypto.randomUUID();
      await files.put(id, file);
      try {
        await db.run('INSERT INTO resources(id,owner,course_id,title,kind,filename,mime,size) VALUES (?,?,?,?,?,?,?,?)', id, user.id, course?.id ?? null, title, kind, clean(file.name, 200) || 'resource', file.type, file.size);
      } catch (error) {
        await files.delete(id);
        throw error;
      }
      return json({ ok: true }, 201);
    }
    const body = await read();
    if (path === '/api/profile') {
      const name = clean(body.name, 80);
      if (!name) fail(400, 'Enter your name.');
      const profile = Object.fromEntries(profiles.map(key => [key, clean(body[key], 1200)]));
      await db.run('UPDATE users SET name=?,profile=? WHERE id=?', name, JSON.stringify(profile), user.id);
      await db.run('UPDATE courses SET trainer=? WHERE owner=?', name, user.id);
    } else if (path === '/api/enroll') {
      allow('Trainee');
      const course = await findCourse(body.course);
      await db.run('INSERT OR IGNORE INTO enrollments(user_id,course_id) VALUES (?,?)', user.id, course.id);
    } else if (path === '/api/progress') {
      allow('Trainee');
      const course = await findCourse(body.course);
      await enrollment(course.id);
      const lessons = JSON.parse(course.lessons);
      if (!Number.isInteger(body.lesson) || !lessons[body.lesson]) fail(400, 'Choose a valid lesson.');
      await db.run(`UPDATE enrollments SET
        progress=CASE WHEN EXISTS(SELECT 1 FROM json_each(progress) WHERE value=?) THEN progress ELSE json_insert(progress,'$[#]',?) END,
        completed=CASE WHEN completed IS NOT NULL THEN completed WHEN json_array_length(progress)+(NOT EXISTS(SELECT 1 FROM json_each(progress) WHERE value=?)) >= ? THEN CURRENT_TIMESTAMP ELSE NULL END
        WHERE user_id=? AND course_id=?`, body.lesson, body.lesson, body.lesson, lessons.length, user.id, course.id);
    } else if (path === '/api/feedback') {
      allow('Trainee');
      const course = await findCourse(body.course);
      await enrollment(course.id);
      const rating = Number(body.rating);
      const comment = clean(body.comment, 2000);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) fail(400, 'Choose a rating and add your feedback.');
      await db.run('INSERT INTO feedback(user_id,course_id,rating,comment) VALUES (?,?,?,?) ON CONFLICT(user_id,course_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,created=CURRENT_TIMESTAMP', user.id, course.id, rating, comment);
    } else if (path === '/api/course') {
      allow('Trainer');
      const title = clean(body.title), category = clean(body.category, 80), description = clean(body.description, 1200), duration = clean(body.duration, 30);
      const lessons = Array.isArray(body.lessons) ? body.lessons.slice(0, 20).map(lesson => [clean(lesson?.title), clean(lesson?.content, 8000)]) : [];
      if (!title || !category || !description || !duration || !lessons.length || lessons.some(lesson => !lesson[0] || !lesson[1])) fail(400, 'Complete the course details and at least one lesson.');
      await db.run('INSERT INTO courses(title,category,trainer,owner,theme,duration,description,lessons) VALUES (?,?,?,?,?,?,?,?)', title, category, user.name, user.id, 'sage', duration, description, JSON.stringify(lessons));
    } else if (path === '/api/questionnaire') {
      allow('Trainer');
      const course = await findCourse(body.course, true);
      const title = clean(body.title), deadline = Date.parse(body.deadline);
      const questions = Array.isArray(body.questions) ? body.questions.slice(0, 30).map(question => ({
        prompt: clean(question?.prompt, 400), options: Array.isArray(question?.options) ? question.options.slice(0, 4).map(item => clean(item)) : [],
        correct: Number(question?.correct)
      })) : [];
      if (!title || !Number.isFinite(deadline) || deadline <= Date.now() || !questions.length || questions.some(q => !q.prompt || q.options.length !== 4 || new Set(q.options).size !== 4 || q.options.some(s => !s) || !Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3)) fail(400, 'Include a title, a future deadline, and four distinct options with one correct answer for every question.');
      await db.run('INSERT INTO questionnaires(course_id,owner,title,deadline,questions) VALUES (?,?,?,?,?)', course.id, user.id, title, new Date(deadline).toISOString(), JSON.stringify(questions));
    } else if (path === '/api/announcement') {
      allow('Admin');
      const title = clean(body.title), content = clean(body.body, 2000);
      if (!title || !content || !kinds.includes(body.kind)) fail(400, 'Choose a type and enter a title and message.');
      await db.run('INSERT INTO announcements(kind,title,body) VALUES (?,?,?)', body.kind, title, content);
    } else if (path === '/api/user') {
      allow('Admin');
      const target = await db.one('SELECT id,email FROM users WHERE id=?', Number(body.id));
      if (!target) fail(404, 'User not found.');
      if (target.id === user.id) fail(400, 'You cannot change your own access.');
      if (demo && demoPeople.slice(0, 4).some(person => person[1] === target.email)) fail(400, 'Built-in demo accounts retain their access.');
      if (!roles.includes(body.role) || !['Pending', 'Approved', 'Suspended'].includes(body.status)) fail(400, 'Choose a valid role and status.');
      await db.run('UPDATE users SET role=?,status=? WHERE id=?', body.role, body.status, Number(body.id));
      await db.run('DELETE FROM sessions WHERE user_id=?', Number(body.id));
    } else fail(404, 'Page not found.');
    return json({ ok: true });
  } catch (error) {
    if (error instanceof RequestError) return json({ error: error.message }, error.status);
    console.error(error);
    return json({ error: 'The request could not be completed.' }, 500);
  }
}

