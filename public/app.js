const root = document.querySelector('#app');
const modal = document.querySelector('#modal');
const notice = document.querySelector('#notice');
const state = { session: null, data: null, auth: 'login', loaded: false, previous: '' };
const icons = {
  home:'<path d="M3 10 12 3l9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
  book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  library:'<path d="M3 4h4v16H3zM10 4h4v16h-4zM17 5l3-1 3 15-3 1z"/>',
  clipboard:'<path d="M8 5H5v16h14V5h-3M8 4h8v4H8zM8 12h8m-8 4h6"/>',
  award:'<circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7m-6-5 1.4 1.5L14 8"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zm5 3h4M12 2v2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  megaphone:'<path d="m4 10 14-5v14L4 14zm0 0H2v4h2m3 1 2 6h3l-1-5m10-7 2-1m-2 7 2 1"/>',
  chart:'<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  play:'<path d="m8 5 12 7-12 7z"/>',
  exit:'<path d="M11 4H4v16h7m-2-8h12m-4-4 4 4-4 4"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.book}</svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatDate = (value, long = false) => new Intl.DateTimeFormat('en', long ? { dateStyle:'medium', timeStyle:'short' } : { month: 'short', day: 'numeric' }).format(new Date(value));
const credentialDate = value => new Intl.DateTimeFormat('en', { dateStyle:'long', timeZone:'UTC' }).format(new Date(value.includes(' ') ? value.replace(' ', 'T') + 'Z' : value));
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(value => value[0]).join('').toUpperCase();
const avatar = name => `<span class="avatar">${esc(initials(name))}</span>`;
const brand = () => `<a class="brand" href="#overview"><img src="/mark.svg" alt=""><span><strong>Schrödinger’s LMS</strong><small>Learning workspace</small></span></a>`;
const tile = theme => `<div class="tile ${['rust','sage','gold'].includes(theme) ? theme : 'sage'}" aria-hidden="true">${icon('book')}</div>`;
const stats = items => `<div class="stat-grid">${items.map(([label,value,name,tone]) => `<div class="stat"><span class="stat-icon ${tone}">${icon(name)}</span><div><strong>${esc(value)}</strong><small>${esc(label)}</small></div></div>`).join('')}</div>`;
const empty = message => `<p class="empty">${esc(message)}</p>`;
const button = (label, action, id = '', style = '', glyph = '') => `<button class="btn ${style}" data-action="${action}" data-id="${id}">${glyph ? icon(glyph) : ''}${esc(label)}</button>`;
const link = (label, page) => `<a class="link" href="#${page}">${esc(label)}</a>`;
const pill = (label, tone = '') => `<span class="pill ${tone}">${esc(label)}</span>`;
const options = (values, chosen) => values.map(value => `<option${value === chosen ? ' selected' : ''}>${esc(value)}</option>`).join('');
const roleLabel = role => ({ Admin: 'Admin', Trainer: 'Teacher', Trainee: 'Student' })[role];
const roleOptions = (roles, chosen) => roles.map(role =>
  `<option value="${esc(role)}"${role === chosen ? ' selected' : ''}>${esc(roleLabel(role))}</option>`).join('');
const courseOptions = chosen => state.data.courses.filter(c => c.owner === state.data.user.id).map(c => `<option value="${c.id}"${c.id === chosen ? ' selected' : ''}>${esc(c.title)}</option>`).join('');
const head = (title, description, action = '') => `<header class="page-head"><div><h1>${esc(title)}</h1><p>${esc(description)}</p></div>${action}</header>`;
const section = (title, body, action = '') => `<section><header class="section-head"><h2>${esc(title)}</h2>${action}</header>${body}</section>`;
const list = rows => `<div class="list">${rows}</div>`;
const table = (headings, rows, fallback) => rows.length ? `<div class="list table-wrap"><table><thead><tr>${headings.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : empty(fallback);
const updateKinds = {
  Announcement:['megaphone','rust'], 'New content':['book','sage'], Achievement:['award','gold'], Notification:['bell','gold']
};
const roleNavigation = {
  Trainee: [
    ['Workspace', [['overview','Overview','home'],['courses','Course catalog','grid'],['learning','My learning','book'],['assessments','Assessments','clipboard'],['library','Teacher library','library']]],
    ['Personal', [['certificates','Certificates','award'],['profile','My profile','user']]]
  ],
  Trainer: [
    ['Workspace', [['overview','Overview','home'],['courses','My courses','book'],['certificate-reviews','Certificate reviews','award'],['assessments','Questionnaires','clipboard'],['library','Teacher library','library'],['participation','Participation','chart']]],
    ['Personal', [['profile','My profile','user']]]
  ],
  Admin: [
    ['Workspace', [['overview','Overview','home'],['users','User management','users'],['courses','Course catalog','grid'],['participation','Learning analytics','chart'],['competency','Competency mapping','target'],['updates','Campus updates','megaphone']]],
    ['Personal', [['profile','My profile','user']]]
  ]
};
function page() {
  const name = location.hash.slice(1) || 'overview';
  return name === 'updates' || roleNavigation[state.data.user.role].flatMap(group => group[1]).some(entry => entry[0] === name) ? name : 'overview';
}
async function api(path, payload) {
  const request = payload === undefined ? {} : {
    method: 'POST',
    headers: payload instanceof FormData ? {} : { 'Content-Type': 'application/json' },
    body: payload instanceof FormData ? payload : JSON.stringify(payload)
  };
  const response = await fetch('/api/' + path, request);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Could not connect. Try again.');
  }
  return response.json();
}
async function refresh() { state.data = await api('workspace'); }
let toastTimer;
function toast(message) {
  clearTimeout(toastTimer);
  notice.textContent = message;
  toastTimer = setTimeout(() => { notice.textContent = ''; }, 4200);
}
function openDialog(title, contents) {
  modal.innerHTML = `<div class="dialog-inner"><div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2><button class="icon-button" aria-label="Close dialog" data-action="close">${icon('close')}</button></div><div class="dialog-body">${contents}</div></div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function feedbackForm(name, contents, label) {
  return `<form class="form" data-form="${name}">${contents}<p class="form-error" role="alert"></p><div class="form-actions"><button type="button" class="btn outline" data-action="close">Cancel</button><button class="btn" type="submit">${esc(label)}</button></div></form>`;
}
const field = (label, name, attrs = '', value = '') => `<label>${esc(label)}<input name="${name}" ${attrs} value="${esc(value)}"></label>`;
const area = (label, name, value = '', attrs = '') => `<label>${esc(label)}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const select = (label, name, choices, attrs = '') => `<label>${esc(label)}<select name="${name}" ${attrs}>${choices}</select></label>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${esc(value)}">`;
function updateRows(limit = Infinity, expanded = false) {
  const rows = state.data.announcements.slice(0, limit).map(item => {
    const [glyph,tone] = updateKinds[item.kind] || updateKinds.Announcement;
    return `<article class="feed-row"><span class="stat-icon ${tone}">${icon(glyph)}</span><div><small>${esc(item.kind)}</small><h3><button data-action="update" data-id="${item.id}">${esc(item.title)}</button></h3>${expanded ? `<p class="meta prose">${esc(item.body)}</p>` : ''}<time datetime="${esc(item.created)}">${formatDate(item.created)}</time></div></article>`;
  });
  return rows.length ? list(rows.join('')) : empty('Updates will appear here when they are published.');
}
function courseRow(course) {
  const total = course.lessons.length;
  return `<article class="course-row">${tile(course.theme)}<div class="text"><h3>${esc(course.title)}</h3><p class="meta">${esc(course.category)} · ${course.progress.length}/${total} lessons</p><progress class="row-progress" aria-label="${esc(course.title)} progress" value="${course.progress.length}" max="${total}"></progress></div>${button(course.completed ? 'Review' : 'Continue','course-detail',course.id,'outline')}</article>`;
}
function traineeHome() {
  const { user, courses, quizzes } = state.data;
  const enrolled = courses.filter(c => c.enrolled);
  const issued = enrolled.filter(c => c.certificate);
  const open = enrolled.find(c => !c.completed);
  const upcoming = quizzes.filter(q => q.score == null && Date.parse(q.deadline) > Date.now() && enrolled.some(c => c.id === q.course_id));
  const firstName = user.name.split(/\s+/)[0];
  const date = new Intl.DateTimeFormat('en', { weekday:'long', month:'long', day:'numeric' }).format(new Date());
  return `<header class="page-head"><div><h1>Welcome back, ${esc(firstName)}.</h1></div><span class="today">${icon('calendar')}${esc(date)}</span></header>
    <section class="hero"><div class="hero-copy"><div class="kicker">${open ? 'Continue learning' : 'Course catalog'}</div><h2>${open ? esc(open.title) : 'Find your next course'}</h2><p>${open ? `${esc(open.category)} · ${open.lessons.length} lessons · ${esc(open.duration)}` : courses.length ? 'Browse courses published by your teachers.' : 'New courses will appear here when your teachers publish them.'}</p>${open ? `<div class="hero-progress"><progress aria-label="Lessons complete" value="${open.progress.length}" max="${open.lessons.length}"></progress><span>${open.progress.length} of ${open.lessons.length} lessons complete</span></div>${button('Resume course','resume',open.id,'','arrow')}` : `<a class="btn" href="#courses">Browse courses ${icon('arrow')}</a>`}</div></section>
    ${stats([['Enrolled courses',enrolled.length,'book','rust'],['Pending assessments',upcoming.length,'clipboard','sage'],['Certificates earned',issued.length,'award','gold']])}
    <div class="dash-grid">${section('My learning', enrolled.length ? list(enrolled.slice(0,3).map(courseRow).join('')) : empty('Enrolled courses will appear here.'),link('View all','learning'))}
    ${section('Campus updates',updateRows(3),link('View all','updates'))}</div>`;
}
function managerHome() {
  const data = state.data, admin = data.user.role === 'Admin';
  const owned = data.courses.filter(c => admin || c.owner === data.user.id);
  const pending = data.users?.filter(user => user.status === 'Pending').length ?? 0;
  const counts = admin
    ? [['Active courses',owned.length,'book','rust'],['Total enrollments',data.participation.length,'users','sage'],['Certificates issued',data.certificateReviews.filter(p => p.issued).length,'award','gold'],['Assessments',data.quizzes.length,'clipboard','rust'],['Assessments submitted',data.scores.length,'chart','sage'],['Pending users',pending,'user','gold']]
    : [['Courses you manage',owned.length,'book','rust'],['Course enrollments',data.participation.length,'users','sage'],['Certificates to review',data.certificateReviews.filter(p => !p.issued).length,'award','gold']];
  return head(admin ? 'Admin overview' : 'Teacher overview', admin ? 'Manage access and keep track of learning across the workspace.' : 'Manage course materials and monitor your students’ progress.',
    admin ? button('Publish update','publish','','','add') : button('Create course','create-course','','','add')) + stats(counts)
    + `<div class="dash-grid">${section(admin ? 'Enrollment activity' : 'Your courses',
      admin ? participationTable(data.participation.slice(0,5)) : owned.length ? list(owned.map(c => `<div class="list-row">${tile(c.theme)}<div><h3>${esc(c.title)}</h3><p>${esc(c.category)} · ${c.lessons.length} lessons</p></div>${button('View course','course-detail',c.id,'outline')}</div>`).join('')) : empty('Create a course to start building your teacher workspace.'),
      link(admin ? 'View analytics' : 'Manage courses', admin ? 'participation' : 'courses'))}${admin ? section('Campus updates',updateRows(3),link('View all','updates')) : section('Certificate reviews',reviewRows(data.certificateReviews.filter(item => !item.issued).slice(0,3)),link('View queue','certificate-reviews'))}</div>`;
}
function catalogCards(courses) {
  return courses.length ? courses.map(c => `<article class="list catalog-card">${tile(c.theme)}<div class="card-copy"><span class="meta">${esc(c.category)} · ${esc(c.duration)}</span><h2>${esc(c.title)}</h2><p>${esc(c.description)}</p><p class="meta">${esc(c.trainer)} · ${c.lessons.length} lessons</p>${button(c.enrolled ? 'View course' : 'Course details','course-detail',c.id,'outline')}</div></article>`).join('') : empty(state.data.courses.length ? 'No courses match these filters.' : 'Courses will appear when a teacher publishes them.');
}
function catalog() {
  const trainer = state.data.user.role === 'Trainer';
  const courses = state.data.courses.filter(c => !trainer || c.owner === state.data.user.id);
  const categories = [...new Set(courses.map(c => c.category))].sort();
  return head(trainer ? 'My courses' : 'Course catalog', trainer ? 'Review the courses and lessons you manage.' : 'Explore training by subject and find your next course.', trainer ? button('Create course','create-course','','','add') : '') +
    `<div class="filters"><label class="search-field">${icon('search')}<input id="catalog-search" type="search" placeholder="Search courses" aria-label="Search courses"></label><select id="catalog-category" aria-label="Course subject"><option value="">All subjects</option>${options(categories)}</select></div><div class="catalog" id="catalog-results">${catalogCards(courses)}</div>`;
}
function assessments() {
  const { user, courses, quizzes } = state.data;
  const trainer = user.role === 'Trainer';
  const available = quizzes.filter(q => !trainer || q.owner === user.id);
  const grouped = Map.groupBy(available, q => q.category);
  const body = [...grouped].map(([category, items]) => section(category, list(items.map(q => {
    const ended = Date.parse(q.deadline) <= Date.now();
    const enrolled = courses.some(c => c.id === q.course_id && c.enrolled);
    const action = trainer ? pill(ended ? 'Closed' : 'Open', ended ? 'gold' : '') :
      q.score !== null ? pill(q.score + ' / ' + q.total) :
      ended ? pill('Closed','gold') :
      enrolled ? button('Start assessment','quiz',q.id,'outline') : button('View course','course-detail',q.course_id,'outline');
    return `<article class="list-row"><span class="stat-icon sage">${icon('clipboard')}</span><div><h3>${esc(q.title)}</h3><p>Deadline ${esc(formatDate(q.deadline,true))}</p></div>${action}</article>`;
  }).join('')))).join('');
  return head(trainer ? 'Questionnaires' : 'Assessments', trainer ? 'Create subject assessments and set submission deadlines.' : 'Find subject assessments and review your scores.',
    trainer ? button('New questionnaire','questionnaire','','','add') : '') +
    `<div class="section-stack">${body || empty('There are no published assessments yet.')}</div>`;
}
function resourceRows(resources) {
  return resources.length ? list(resources.map(r => `<article class="list-row"><span class="stat-icon sage">${icon(r.kind === 'Recorded lecture' ? 'play' : 'library')}</span><div><h3>${esc(r.title)}</h3><p>${esc(r.kind)} · ${esc(r.trainer)}${r.course ? ' · ' + esc(r.course) : ''}</p></div><a class="btn outline" href="/api/download/${encodeURIComponent(r.id)}">${icon('download')} Download</a>${r.kind === 'Recorded lecture' ? button('Play recording','lecture',encodeURIComponent(r.id),'outline','play') : ''}</article>`).join('')) : empty(state.data.resources.length ? 'No resources match these filters.' : 'Study materials, presentations, and recordings will appear when a teacher uploads them.');
}
function library() {
  const trainer = state.data.user.role === 'Trainer';
  return head('Teacher library','Find recorded lectures, presentations and study materials.',trainer ? button('Upload resource','upload','','','add') : '') +
    `<div class="filters"><label class="search-field">${icon('search')}<input id="library-search" type="search" placeholder="Search resources" aria-label="Search resources"></label><select id="library-kind" aria-label="Resource type"><option value="">All resource types</option>${options(['Recorded lecture','Presentation','Study material'])}</select></div><div id="library-results">${resourceRows(state.data.resources)}</div>`;
}
const profileFields = [['Qualifications','qualifications'],['Work experience','experience'],['Interests','interests'],['Skills and subjects','skills'],['Professional certificates','certificates']];
function profile() {
  const { user } = state.data;
  const security = state.session.demo ? '' : button('Change password','change-password','','outline');
  return head('My profile','Keep your qualifications, experience and skills up to date.',security) + `<div class="panel"><form class="form" data-form="profile">
    <div class="form-grid">${field('Full name','name','required maxlength="80" autocomplete="name"',user.name)}${field('Email','email','disabled',user.email)}${profileFields.map(([label,key]) => area(label,key,user.profile[key],'maxlength="1200"')).join('')}</div>
    <p class="form-error" role="alert"></p><div class="form-actions"><button class="btn" type="submit">Save profile</button></div></form></div>`;
}
function certificates() {
  const completed = state.data.courses.filter(c => c.completed);
  const issued = completed.filter(c => c.certificate);
  const waiting = completed.filter(c => !c.certificate);
  return head('Certificates','View your credentials and track teacher approvals.') + (completed.length ? `<div class="section-stack">
    ${issued.length ? section('Issued',`<div class="credential-grid">${issued.map(c => `<article class="credential-card"><span class="credential-seal">${icon('award')}</span><h3>${esc(c.certificate.course_title)}</h3><p>Issued ${credentialDate(c.certificate.issued)}</p>${button('View certificate','certificate',c.id,'outline','arrow')}</article>`).join('')}</div>`) : ''}
    ${waiting.length ? section('Awaiting teacher approval',list(waiting.map(c => `<article class="list-row"><div><h3>${esc(c.title)}</h3><p>Completed ${credentialDate(c.completed)}</p></div>${pill('Pending review','gold')}</article>`).join(''))) : ''}
    </div>` : empty('Complete a course to earn your first certificate.'));
}
function reviewRows(records) {
  return records.length ? list(records.map(item => `<article class="list-row"><div><h3>${esc(item.name)}</h3><p>${esc(item.title)} · Completed ${credentialDate(item.completed)}</p></div>${button('Review','review-certificate',item.course_id + ':' + item.user_id,'outline','arrow')}</article>`).join('')) : empty('No certificates are waiting for review.');
}
function certificateReviews() {
  const records = state.data.certificateReviews;
  return head('Certificate reviews','Approve certificates for students who completed your courses.') + `<div class="section-stack">${section('Awaiting approval',reviewRows(records.filter(item => !item.issued)))}
    ${section('Issued certificates',table(['Student','Course','Issued'],records.filter(item => item.issued).map(item => [esc(item.name),esc(item.title),credentialDate(item.issued)]),'No certificates have been issued yet.'))}</div>`;
}
const certificatePolicyLabel = mode => mode === 'review' ? 'Teacher approval' : 'Automatic on completion';
const policyField = (name, mode = 'automatic') => select('Certificate issuance',name,['automatic','review'].map(value => `<option value="${value}"${value === mode ? ' selected' : ''}>${certificatePolicyLabel(value)}</option>`).join(''));
function certificatePaper(certificate) {
  return `<article class="certificate"><div class="certificate-paper"><div class="certificate-mast"><img src="/mark.svg" alt="" width="30" height="30"><span>Schrödinger’s LMS</span></div>
    <h3>Certificate of completion</h3><p class="certificate-intro">Awarded to</p><p class="certificate-name">${esc(certificate.recipient)}</p><p class="certificate-intro">for completing</p><h4>${esc(certificate.course_title)}</h4>
    <dl class="certificate-details"><div><dt>Course teacher</dt><dd>${esc(certificate.issuer)}</dd></div><div><dt>Completed</dt><dd>${credentialDate(certificate.completed)}</dd></div><div><dt>Issued</dt><dd>${credentialDate(certificate.issued)}</dd></div><div><dt>Credential ID</dt><dd class="credential-reference">${esc(certificate.reference.toUpperCase())}</dd></div></dl></div></article>`;
}
function certificateDialog(course) {
  const certificate = course.certificate;
  if (!certificate) return;
  const token = certificate.share_token;
  const label = token ? 'Disable sharing' : 'Enable sharing';
  const url = token ? new URL('/#verify/' + token, location.origin).href : '';
  openDialog('Certificate details',certificatePaper(certificate) + `<div class="certificate-sharing"><div><h3>Verification link</h3><p>${token ? 'Anyone with this link can verify your certificate and see the details above.' : 'Your certificate is private. Enable sharing to create a verification link.'}</p></div>
    ${token ? `<label>Shareable link<input id="certificate-link" type="url" readonly value="${esc(url)}"></label>` : ''}
    <div class="form-actions">${button('Print / Save PDF','print','','outline','download')}${button(label,token ? 'unshare-certificate' : 'share-certificate',course.id,'outline')}${token ? button('Copy link','copy-certificate') : ''}</div></div>`);
}
async function renderVerification(token) {
  document.title = 'Verify certificate | Schrödinger’s LMS';
  const layout = body => `<main class="verification" id="main" tabindex="-1"><a href="/" class="verification-home">${icon('home')} Back to Schrödinger’s LMS</a>${body}</main>`;
  root.innerHTML = layout('<p role="status">Checking certificate…</p>');
  try {
    const { certificate } = await api('certificate/verify?token=' + encodeURIComponent(token));
    if (location.hash !== '#verify/' + token) return;
    root.innerHTML = layout(head('Verified certificate','This credential was issued by Schrödinger’s LMS.') + certificatePaper(certificate));
  } catch (error) {
    if (location.hash !== '#verify/' + token) return;
    root.innerHTML = layout(head('Certificate unavailable',error.message));
  }
}
function participationTable(records) {
  return table(['Student','Course','Lessons','Completion'],records.map(p => [esc(p.name),esc(p.title),`${p.progress} / ${p.lessonCount}`,p.completed ? pill('Completed') : pill('In progress','gold')]),'No enrollment activity yet.');
}
function participation() {
  const { participation, scores, feedback, user } = state.data;
  const admin = user.role === 'Admin';
  return head(admin ? 'Learning analytics' : 'Participation','Review course progress, assessment performance and student feedback.') + `<div class="section-stack">
    ${section('Course participation',participationTable(participation))}
    ${section('Assessment results', table(['Student','Assessment','Score','Submitted'],scores.map(s => [esc(s.name),esc(s.title),`${s.score} / ${s.total}`,esc(formatDate(s.submitted))]),'No assessments have been submitted.'))}
    ${section('Course feedback', table(['Course','Rating','Feedback'],feedback.map(f => [esc(f.title),`${f.rating} / 5`,esc(f.comment)]),'No course feedback yet.'))}
    </div>`;
}
function userManagement() {
  const { users, user } = state.data;
  return head('User management','Approve registrations, assign roles and manage workspace access.') +
    table(['Name','Email','Role','Status','Access'],users.map(u => [esc(u.name),esc(u.email),esc(roleLabel(u.role)),pill(u.status,u.status === 'Approved' ? '' : u.status === 'Pending' ? 'gold' : 'rust'),u.id === user.id ? '<span class="meta">You</span>' : button('Manage','user-access',u.id,'outline')]),'No user registrations yet.');
}
function competencyResults(value) {
  const query = value.trim().toLowerCase();
  const trainers = state.data.users.filter(u => u.role === 'Trainer' && u.status === 'Approved').map(u => {
    const skills = (u.profile.skills || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    const owned = state.data.courses.filter(c => c.owner === u.id);
    const subjects = [...new Set(owned.map(c => c.category))];
    const matches = [...new Set([...skills, ...subjects])].filter(s => !query || s.toLowerCase().includes(query) || query.includes(s.toLowerCase()));
    return { ...u, skills, subjects, matches };
  }).filter(u => !query || u.matches.length).sort((a,b) => b.matches.length - a.matches.length);
  return table(['Teacher','Matching competencies','Qualifications','Training subjects'],trainers.map(t => [esc(t.name),esc(t.matches.join(', ') || '—'),esc(t.profile.qualifications || '—'),esc(t.subjects.join(', ') || '—')]),'No approved teachers match this subject.');
}
function competency() {
  return head('Competency mapping','Find approved teachers by declared skills and course subjects.') +
    `<div class="filters"><label class="search-field">${icon('search')}<input id="competency-search" type="search" placeholder="Find a skill or subject" aria-label="Find a skill or subject" list="subjects"></label><datalist id="subjects">${options([...new Set(state.data.courses.map(c => c.category))])}</datalist></div><div id="competency-results">${competencyResults('')}</div>`;
}
function updates() {
  const admin = state.data.user.role === 'Admin';
  return head('Campus updates','Read workspace announcements, achievements and new learning content.',admin ? button('Publish update','publish','','','add') : '') + updateRows(Infinity,true);
}
const views = {
  overview: () => state.data.user.role === 'Trainee' ? traineeHome() : managerHome(),
  courses: catalog, learning: () => {
    const enrolled = state.data.courses.filter(c => c.enrolled);
    return head('My learning','Continue enrolled courses and review your completed lessons.', '<a class="btn outline" href="#courses">Browse courses</a>') +
      (enrolled.length ? list(enrolled.map(courseRow).join('')) : empty('You have not enrolled in any courses yet.'));
  },
  assessments, library, profile, certificates, 'certificate-reviews':certificateReviews, participation, users:userManagement, competency, updates
};
function renderWorkspace(focus) {
  const { user } = state.data;
  const current = page();
  const groups = roleNavigation[user.role];
  const label = groups.flatMap(group => group[1]).find(entry => entry[0] === current)?.[1] || 'Campus updates';
  const nav = groups.map(([title, links]) => `<div class="nav-group"><p class="nav-title">${esc(title)}</p>${links.map(([id,name,glyph]) => `<a class="nav-item" href="#${id}"${id === current ? ' aria-current="page"' : ''}>${icon(glyph)}${esc(name)}</a>`).join('')}</div>`).join('');
  root.innerHTML = `<div class="layout"><aside class="sidebar" id="sidebar">${brand()}<nav aria-label="Workspace navigation" class="section-stack">${nav}</nav><div class="sidebar-bottom">
    ${state.session.demo ? `<div class="switcher"><label for="demo-role">Demo workspace</label><select id="demo-role" aria-label="Switch demo role">${roleOptions(['Trainee','Trainer','Admin'],user.role)}</select></div>` : ''}
    <div class="account">${avatar(user.name)}<div class="account-info"><strong>${esc(user.name)}</strong><small>${esc(roleLabel(user.role))}</small></div><button class="icon-button" type="button" data-action="logout" aria-label="Sign out" title="Sign out">${icon('exit')}</button></div></div></aside>
    <button class="menu-shade" type="button" data-action="menu" aria-label="Close navigation" hidden></button>
    <div class="workspace"><header class="topbar"><div class="breadcrumb"><button class="icon-button menu-button" data-action="menu" aria-label="Toggle navigation" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button><span class="root">Workspace</span><span class="slash">/</span><strong>${esc(label)}</strong></div><div class="top-actions"><a class="icon-button" href="#updates" aria-label="Campus updates" title="Campus updates">${icon('bell')}</a><a class="avatar" href="#profile" aria-label="My profile">${esc(initials(user.name))}</a></div></header>
    <main class="main" id="main" tabindex="-1">${views[current]()}</main></div></div>`;
  document.title = label + ' | Schrödinger’s LMS';
  if (focus) document.querySelector('#main').focus();
}
function renderAuth() {
  const isSignup = state.auth === 'signup', demo = state.session?.demo;
  document.title = (isSignup ? 'Create an account' : 'Sign in') + ' | Schrödinger’s LMS';
  root.innerHTML = `<div class="auth"><main class="auth-main" id="main">${brand()}<div class="auth-form">
    <h1 tabindex="-1">${isSignup ? 'Create an account' : 'Sign in'}</h1>
    <form class="form" data-form="${isSignup ? 'signup' : 'login'}">
      ${isSignup ? field('Full name','name','required maxlength="80" autocomplete="name"') : ''}${field('Email','email','type="email" required autocomplete="email"')}
      ${field('Password','password',isSignup ? 'type="password" required minlength="12" maxlength="128" autocomplete="new-password"' : 'type="password" required maxlength="128" autocomplete="current-password"')}
      <fieldset class="role-choice"><legend>${isSignup ? 'Requested role' : 'Sign in as'}</legend>${(isSignup ? ['Trainee','Trainer'] : ['Trainee','Trainer','Admin']).map(role => `<label><input type="radio" name="role" value="${role}" required><span>${roleLabel(role)}</span></label>`).join('')}</fieldset>${isSignup ? '<p class="form-help">Use at least 12 characters. An admin approves new accounts before you can sign in.</p>' : ''}
      <p class="form-error" role="alert"></p><button class="btn" type="submit">${isSignup ? 'Request access' : 'Sign in'}</button></form>
      <p><button class="link" data-action="toggle-auth">${isSignup ? 'Back to sign in' : 'Create an account'}</button></p>
    ${demo ? '<p><button class="btn outline" data-action="enter-demo">Open student demo</button></p>' : ''}</div></main><div class="auth-photo" aria-hidden="true"></div></div>`;
}
const findCourse = id => state.data.courses.find(c => c.id === id);
function courseDetail(course) {
  const { user } = state.data;
  const trainee = user.role === 'Trainee', visible = course.enrolled || course.owner === user.id || user.role === 'Admin';
  const teacher = user.role === 'Trainer' && course.owner === user.id;
  const lessons = course.lessons.map(([title],i) => `<article class="course-row"><span class="stat-icon ${course.progress.includes(i) ? 'sage' : 'rust'}">${icon(course.progress.includes(i) ? 'check' : 'book')}</span><div class="text"><h3>${esc(title)}</h3><p class="meta">Lesson ${i + 1}${course.progress.includes(i) ? ' · Complete' : ''}</p></div>${visible ? button('Open','lesson',course.id + ':' + i,'outline') : ''}</article>`).join('');
  const status = course.certificate ? 'Issued' : course.completed ? 'Awaiting teacher approval' : certificatePolicyLabel(course.certificate_mode);
  openDialog(course.title,`<p>${esc(course.description)}</p><p class="meta">${esc(course.category)} · ${esc(course.trainer)} · ${esc(course.duration)}</p>
    <div class="course-credential"><div><strong>Completion certificate</strong><p class="meta">${esc(status)}</p></div>${teacher ? button('Certificate settings','certificate-settings',course.id,'outline','settings') : course.certificate ? button('View certificate','certificate',course.id,'outline') : ''}</div>
    ${list(lessons)}<div class="form-actions">${!trainee ? '' : course.enrolled ? button('Give feedback','feedback',course.id,'outline') : button('Enroll in course','enroll',course.id)
  }</div>`);
}
function lesson(course, index) {
  const item = course.lessons[index];
  if (!item?.[1]) return;
  const complete = course.progress.includes(index);
  const trainee = state.data.user.role === 'Trainee';
  const next = index + 1 < course.lessons.length;
  openDialog(item[0],`<p class="meta">${esc(course.title)} · Lesson ${index + 1} of ${course.lessons.length}</p><div class="prose">${esc(item[1])}</div><div class="form-actions">
    ${button('Course outline','course-detail',course.id,'outline')}
    ${trainee && !complete ? button('Mark complete','complete',course.id + ':' + index) : next ? button('Next lesson','lesson',course.id + ':' + (index + 1)) : ''}</div>`);
}
function quizDialog(id, quiz) {
  const questions = quiz.questions.map((q,i) => `<fieldset class="question"><legend>${i + 1}. ${esc(q.prompt)}</legend>${q.options.map((value,index) =>
    `<label class="choice"><input type="radio" name="answer-${i}" value="${index}" required>${esc(value)}</label>`).join('')}</fieldset>`).join('');
  openDialog(quiz.title, `<p class="meta">Deadline ${esc(formatDate(quiz.deadline,true))} · ${quiz.questions.length} questions</p>` +
    feedbackForm('quiz',hidden('id',id) + hidden('count',quiz.questions.length) + questions,'Submit assessment'));
}
function editableLesson(i) {
  return `<fieldset class="question entry"><legend>Lesson ${i}</legend>${field('Lesson title','lesson-title','required maxlength="200"')}${area('Lesson content','lesson-content','','required maxlength="8000"')}</fieldset>`;
}
function editableQuestion(i) {
  return `<fieldset class="question entry"><legend>Question ${i}</legend>${field('Question','prompt','required maxlength="400"')}
  <div class="form-grid">${['A', 'B', 'C', 'D'].map((letter,index) => field('Option ' + letter,'option-' + index,'required maxlength="200"')).join('')}</div>
  ${select('Correct answer','correct','<option value="">Choose an option</option>' + ['A','B','C','D'].map((letter,index) => `<option value="${index}">${letter}</option>`).join(''),'required')}</fieldset>`;
}
function createDialog() {
  openDialog('Create course', feedbackForm('course',
    field('Course title','title','required maxlength="200"') +
    `<div class="form-grid">${field('Subject','category','required maxlength="80"')}${field('Estimated duration','duration','required maxlength="30" placeholder="e.g. 1h 30m"')}</div>` +
    area('Course description','description','','required maxlength="1200"') +
    policyField('certificateMode') + '<p class="form-help">Choose whether students receive certificates immediately or after you review their completion.</p>' +
    `<div class="section-stack" id="entries">${editableLesson(1)}</div><div class="question-tools">${button('Add lesson','add-entry','','outline','add')}${button('Remove last','remove-entry','','outline')}</div>`,
    'Publish course'));
}
function questionnaireDialog() {
  if (!courseOptions()) {
    openDialog('New questionnaire','<p>Create a course first so students can enroll and access its questionnaire.</p><div class="form-actions">' + button('Create course','create-course') + '</div>');
    return;
  }
  openDialog('New questionnaire', feedbackForm('questionnaire',
    field('Assessment title','title','required maxlength="200"') + select('Course','course',courseOptions(),'required') +
    field('Submission deadline','deadline','type="datetime-local" required') +
    `<div class="section-stack" id="entries">${editableQuestion(1)}</div><div class="question-tools">${button('Add question','add-entry','','outline','add')}${button('Remove last','remove-entry','','outline')}</div>`,
    'Publish questionnaire'));
}
function uploadDialog() {
  openDialog('Upload resource',feedbackForm('upload',field('Resource title','title','required maxlength="200"') +
    select('Resource type','kind',options(['Study material','Presentation','Recorded lecture'])) +
    select('Related course','course','<option value="">General resource</option>' + courseOptions()) +
    '<label>File<input name="file" type="file" accept=".pdf,.ppt,.pptx,.txt,.mp4,.webm" required></label><p class="form-help">PDF, PPT, PPTX, TXT, MP4, or WebM. Maximum 25 MB.</p>','Upload resource'));
}
function publishDialog() {
  openDialog('Publish campus update',feedbackForm('announcement',
    select('Update type','kind',options(Object.keys(updateKinds))) + field('Title','title','required maxlength="200"') +
    area('Message','body','','required maxlength="2000"'),'Publish update'));
}
function changeUser(id) {
  const person = state.data.users.find(u => u.id === id);
  if (!person) return;
  openDialog('Manage access',`<p>${esc(person.name)} · ${esc(person.email)}</p>` +
    feedbackForm('user',hidden('id',id) + select('Role','role',roleOptions(['Trainee','Trainer','Admin'],person.role)) +
    select('Approval status','status',options(['Pending','Approved','Suspended'],person.status)),'Save access'));
}
async function switchRole(role) {
  state.session = await api('demo',{ role });
  await refresh();
  if (location.hash !== '#overview') history.replaceState(null,'','#overview');
  renderWorkspace(false);
}
async function updateWorkspace(message) {
  await refresh();
  renderWorkspace(false);
  if (message) toast(message);
}
let commandRunning = false;
root.addEventListener('click', onClick);
modal.addEventListener('click', onClick);
async function onClick(event) {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  event.preventDefault();
  if (commandRunning) return;
  const action = target.dataset.action;
  const [id,index] = target.dataset.id?.split(':').map(Number) || [];
  const course = findCourseMaybe(id);
  commandRunning = true;
  try {
    if (action === 'menu') {
      const shown = document.querySelector('.layout').classList.toggle('menu-open');
      document.querySelector('.menu-shade').hidden = !shown;
      document.querySelector('.menu-button').setAttribute('aria-expanded',shown);
      if (shown) document.querySelector('.sidebar .nav-item').focus();
      else document.querySelector('.menu-button').focus();
    } else if (action === 'close') modal.close();
    else if (action === 'toggle-auth') {
      state.auth = state.auth === 'login' ? 'signup' : 'login';
      renderAuth();
      root.querySelector('.auth-form h1').focus();
    }
    else if (action === 'change-password') {
      openDialog('Change password',feedbackForm('password',
        field('Current password','current','type="password" required maxlength="128" autocomplete="current-password"') +
        field('New password','next','type="password" required minlength="12" maxlength="128" autocomplete="new-password"') +
        field('Confirm new password','confirm','type="password" required minlength="12" maxlength="128" autocomplete="new-password"') +
        '<p class="form-help">Changing your password signs you out on all devices.</p>','Change password'));
    } else if (action === 'enter-demo') await switchRole('Trainee');
    else if (action === 'logout') {
      await api('logout',{});
      if (state.session.demo) sessionStorage.setItem('capacity-signed-out','1');
      state.data = null;
      state.session.user = null;
      state.auth = 'login';
      renderAuth();
    } else if (action === 'course-detail' && course) courseDetail(course);
    else if (action === 'resume' && course) lesson(course,course.lessons.findIndex((_,i) => !course.progress.includes(i)));
    else if (action === 'lesson' && course) lesson(course,index);
    else if (action === 'enroll' && course) {
      await api('enroll',{ course:id });
      await updateWorkspace('You are enrolled.');
      courseDetail(findCourse(id));
    } else if (action === 'complete' && course) {
      await api('progress',{ course:id,lesson:index });
      await updateWorkspace();
      const updated = findCourse(id);
      if (updated.completed) openDialog('Course completed',`<p>You finished ${esc(updated.title)}. ${updated.certificate ? 'Your certificate is ready.' : 'Your teacher will review your completion before issuing your certificate.'}</p><div class="form-actions">${updated.certificate ? button('View certificate','certificate',id) : '<a class="btn" href="#certificates">Go to certificates</a>'}</div>`);
      else { lesson(updated,index); toast('Lesson completed.'); }
    } else if (action === 'feedback' && course) {
      openDialog('Course feedback',`<p>${esc(course.title)}</p>` + feedbackForm('feedback',hidden('course',id) +
        select('Rating','rating','<option value="">Choose a rating</option>' + options(['5','4','3','2','1']),'required') +
        area('What worked well or could be improved?','comment','','required maxlength="2000"'),'Send feedback'));
    } else if (action === 'quiz') quizDialog(id,await api('quiz/' + id));
    else if (action === 'lecture') {
      const resourceId = target.dataset.id;
      const resource = state.data.resources.find(r => r.id === resourceId && r.kind === 'Recorded lecture');
      if (resource) openDialog(resource.title, `<video class="recorded-lecture" controls playsinline preload="metadata" src="/api/download/${encodeURIComponent(resource.id)}?inline=1"></video><a class="link" href="/api/download/${encodeURIComponent(resource.id)}">Download recording</a>`);
    } else if (action === 'certificate' && course?.certificate) {
      certificateDialog(course);
    } else if (action === 'certificate-settings' && course) {
      openDialog('Certificate settings',`<p>${esc(course.title)}</p>` + feedbackForm('certificate-policy',hidden('course',id) + policyField('mode',course.certificate_mode) + '<p class="form-help">This setting applies to future completions. Students already in your review queue still need approval.</p>','Save certificate settings'));
    } else if (action === 'review-certificate') {
      const request = state.data.certificateReviews.find(item => item.course_id === id && item.user_id === index && !item.issued);
      if (request) openDialog('Approve certificate',`<p><strong>${esc(request.name)}</strong> completed <strong>${esc(request.title)}</strong> on ${credentialDate(request.completed)}.</p>` + feedbackForm('certificate-approve',hidden('course',id) + hidden('student',index),'Approve and issue'));
    } else if ((action === 'share-certificate' || action === 'unshare-certificate') && course?.certificate) {
      const enabled = action === 'share-certificate';
      await api('certificate-share',{course:id,enabled});
      await updateWorkspace(enabled ? 'Verification link enabled.' : 'Verification link disabled.');
      certificateDialog(findCourse(id));
    } else if (action === 'copy-certificate') {
      const input = modal.querySelector('#certificate-link');
      try { await navigator.clipboard.writeText(input.value); toast('Verification link copied.'); }
      catch { input.focus(); input.select(); toast('Select and copy the verification link.'); }
    } else if (action === 'print') window.print();
    else if (action === 'update') {
      const item = state.data.announcements.find(a => a.id === id);
      if (item) openDialog(item.title,`<p class="meta">${esc(item.kind)} · ${esc(formatDate(item.created))}</p><p class="prose">${esc(item.body)}</p>`);
    } else if (action === 'create-course') createDialog();
    else if (action === 'questionnaire') questionnaireDialog();
    else if (action === 'add-entry') {
      const container = modal.querySelector('#entries'), form = container.closest('form').dataset.form;
      const i = container.childElementCount + 1;
      const limit = form === 'course' ? 20 : 30;
      if (i <= limit) {
        container.insertAdjacentHTML('beforeend',form === 'course' ? editableLesson(i) : editableQuestion(i));
        container.lastElementChild.querySelector('input').focus();
      }
    } else if (action === 'remove-entry') {
      const container = modal.querySelector('#entries');
      if (container.childElementCount > 1) container.lastElementChild.remove();
    } else if (action === 'upload') uploadDialog();
    else if (action === 'publish') publishDialog();
    else if (action === 'user-access') changeUser(id);
  } catch (error) {
    if (modal.open) {
      const errorBlock = modal.querySelector('.form-error');
      if (errorBlock) errorBlock.textContent = error.message;
      else openDialog('Could not complete action',`<p>${esc(error.message)}</p>`);
    } else toast(error.message);
  } finally { commandRunning = false; }
}
function findCourseMaybe(id) { return state.data?.courses.find(c => c.id === id); }
root.addEventListener('submit', onSubmit);
modal.addEventListener('submit', onSubmit);
async function onSubmit(event) {
  const form = event.target;
  const name = form.dataset.form;
  if (!name) return;
  event.preventDefault();
  const submit = form.querySelector('button[type=submit]');
  if (submit.disabled) return;
  const errorNode = form.querySelector('.form-error');
  submit.disabled = true;
  errorNode.textContent = '';
  try {
    const fields = new FormData(form);
    let payload = Object.fromEntries(fields);
    let endpoint = name;
    if (name === 'upload') payload = fields;
    if (name === 'course') {
      payload.lessons = [...form.querySelectorAll('.entry')].map(entry => ({
        title:entry.querySelector('[name=lesson-title]').value, content:entry.querySelector('[name=lesson-content]').value
      }));
    } else if (name === 'questionnaire') {
      payload.deadline = new Date(payload.deadline).toISOString();
      payload.questions = [...form.querySelectorAll('.entry')].map(entry => ({
        prompt:entry.querySelector('[name=prompt]').value,
        options:[0,1,2,3].map(i => entry.querySelector('[name=option-' + i + ']').value),
        correct:entry.querySelector('[name=correct]').value
      }));
    } else if (name === 'quiz') {
      endpoint = 'quiz/' + Number(payload.id);
      payload = { answers: Array.from({ length:Number(payload.count) },(_,i) => Number(payload['answer-' + i])) };
    }
    const result = await api(endpoint,payload);
    if (name === 'login') {
      state.session = result;
      await refresh();
      renderWorkspace(true);
    } else if (name === 'signup') {
      state.auth = 'login';
      renderAuth();
      toast('New account requests are sent to an admin for approval.');
    } else if (name === 'password') {
      modal.close();
      state.data = null;
      state.session.user = null;
      state.auth = 'login';
      renderAuth();
      toast('Password changed. Sign in with your new password.');
    } else if (name === 'quiz') {
      await updateWorkspace();
      openDialog('Assessment submitted',`<p>You answered <strong>${result.score} of ${result.total}</strong> questions correctly.</p><div class="form-actions">${button('Done','close')}</div>`);
    } else {
      if (modal.open) modal.close();
      const messages = { profile:'Profile saved.',course:'Course published.',questionnaire:'Questionnaire published.',upload:'Resource uploaded.',announcement:'Update published.',user:'User access updated.',feedback:'Feedback sent.', 'certificate-policy':'Certificate settings saved.', 'certificate-approve':'Certificate issued.' };
      await updateWorkspace(messages[name]);
      if (name === 'certificate-policy') courseDetail(findCourse(Number(payload.course)));
    }
  } catch (error) { errorNode.textContent = error.message; }
  finally { submit.disabled = false; }
}
function filterContent(event) {
  const { id } = event.target;
  if (id.startsWith('catalog-')) {
    const query = root.querySelector('#catalog-search').value.trim().toLowerCase();
    const category = root.querySelector('#catalog-category').value;
    const { user,courses } = state.data;
    root.querySelector('#catalog-results').innerHTML = catalogCards(courses.filter(c =>
      (user.role !== 'Trainer' || c.owner === user.id) && (!category || c.category === category) &&
      [c.title,c.trainer,c.category].some(value => value.toLowerCase().includes(query))));
  } else if (id.startsWith('library-')) {
    const query = root.querySelector('#library-search').value.trim().toLowerCase(), kind = root.querySelector('#library-kind').value;
    root.querySelector('#library-results').innerHTML = resourceRows(state.data.resources.filter(r =>
      (!kind || r.kind === kind) && [r.title,r.trainer,r.course].some(value => value?.toLowerCase().includes(query))));
  } else if (id === 'competency-search') root.querySelector('#competency-results').innerHTML = competencyResults(event.target.value);
}
root.addEventListener('input',filterContent);
root.addEventListener('change',async event => {
  if (event.target.id === 'demo-role') {
    event.target.disabled = true;
    try { await switchRole(event.target.value); }
    catch (error) { toast(error.message); renderWorkspace(false); }
  } else if (event.target.tagName === 'SELECT') filterContent(event);
});
root.addEventListener('keydown',event => {
  if (event.key === 'Escape' && root.querySelector('.layout.menu-open')) root.querySelector('.menu-button').click();
});
document.querySelector('.skip').addEventListener('click',event => {
  if (!location.hash.startsWith('#verify/')) return;
  event.preventDefault();
  root.querySelector('#main')?.focus();
});
window.addEventListener('hashchange',() => {
  if (location.hash === '#main') return;
  if (modal.open) modal.close();
  if (location.hash.startsWith('#verify/') || !state.session) void start();
  else if (state.data) renderWorkspace(true);
});
async function start() {
  try {
    if (location.hash.startsWith('#verify/')) return await renderVerification(location.hash.slice(8));
    state.session = await api('session');
    if (state.session.user && state.session.user.status === 'Approved') {
      await refresh();
      renderWorkspace(false);
    } else if (state.session.demo && !sessionStorage.getItem('capacity-signed-out')) await switchRole('Trainee');
    else renderAuth();
  } catch (error) {
    root.innerHTML = `<main id="main" class="main">${head('Workspace unavailable',error.message)}<a class="btn outline" href="/">Reload</a></main>`;
  }
}
start();

