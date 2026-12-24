// FD Team: the employee policy shown in the workers app (Policy tab) and used by the AI to answer questions.
'use strict';
const VERSION = '2026-12';
const SECTIONS = [
  { id: 'welcome', title: 'Welcome to First Digitals', body: [
    'This policy explains how we work, how your work is measured and how you are rewarded. It applies to every team member: editors, designers, analysts, managers and HR.',
    'The person doing the work is the expert on that work. The admin (the owner) has the final say on everything.'
  ] },
  { id: 'one-voice', title: 'One voice to the client', body: [
    'Clients see every reply from the team as "First Digitals". They cannot tell who wrote it, so write like the company: polite, clear and fast.',
    'In your app, every studio message shows who sent it ("You", a teammate\'s name or "Admin"), so you always know what you said and what you didn\'t.',
    'Never share your login, client files or client details outside the company. The app and everything in it belong to First Digitals.'
  ] },
  { id: 'ai', title: 'The AI and what it studies', body: [
    'The built-in AI reads client chats, team chats, voice-note captions, call and meeting captions and the roadmap. It works out who a client message is for (even when the client names no one) and sends you exactly what is needed, with the work it is about.',
    'You can ask the AI at any time: "What do I need to do now?", "What did the client say?", "When is this due?".',
    'The AI is fair, not final. It prepares reports and letters; the admin decides.'
  ] },
  { id: 'start', title: 'When work starts', body: [
    'Work does not start the day a roadmap is created. It starts when the client has sent everything needed (the brief): for example the footage and format for a video, or the size and text for a flyer.',
    'Until then the piece shows "Waiting for the client", and your clock is not running. Ask the client for what is missing; the AI writes the message for you.',
    'The admin can also set the start and the time allowed for any piece.'
  ] },
  { id: 'time', title: 'Time allowed and fair measurement', body: [
    'Every piece gets a time based on how much work it really is, measured in work points (1 point = about 1 hour of focused work):',
    'A design is about 2.5 points, a 10-slide carousel about 9, a short reel about 3, a 30-minute video edit about 37, a logo or brand kit about 16, a landing page about 30.',
    'So a designer who finishes 20 designs in 3 days (50 points) has done more than an editor who finishes 2 short videos in the same 3 days, and the scores show it. Nobody is compared on number of pieces alone.',
    'When several pieces start together, the later ones get more time: the 20th flyer is not due the same day as the first.',
    'Days you are on leave are not counted.'
  ] },
  { id: 'score', title: 'Your score', body: [
    'Your score (0 to 100) updates by itself, from the last 30 days:',
    'Speed (40%): how fast you sent each piece for review, compared with the time it deserved.',
    'Quality (25%): how often clients approve your work without asking for changes.',
    'Replies (15%): how fast you act on client messages the AI passes to you.',
    'On time (20%): how many pieces were in before their time ran out.',
    'Ranks and work points are shown to the team so good work is seen.'
  ] },
  { id: 'review', title: 'Review before the client sees it', body: [
    'Every piece goes to team review before it goes to the client. Upload it in the piece and press "Send for review".',
    'Teammates and HR can look at it and suggest improvements. Suggestions are welcome; decisions are not theirs.',
    'You, the expert who made it, decide the final version and press "Send to client". Only the admin can overrule you.'
  ] },
  { id: 'blockers', title: 'If something is holding you back', body: [
    'Say it in chat as soon as it happens: no data, no tools, missing files, late payment, unclear brief. Ask questions early.',
    'The AI reads the full story, not only one side. If you asked and were not answered, or someone did not pay or provide what you needed, that is recorded as a blocker and is not your fault.'
  ] },
  { id: 'meetings', title: 'Meetings', body: [
    'Live captions are on in every team call, and the AI reads them.',
    'Strategy meetings are allowed, but no more than 1 hour a week in total.',
    'No "what have you done this week?" meetings. Progress is in the app for HR and the admin to see.',
    'No meetings called to blame or embarrass someone. Raise problems privately and with facts.',
    'Monday to Wednesday are focus days: no team meetings during working hours unless the admin approves an urgent one.',
    'Whoever calls an unnecessary meeting gets a warning the first time and a penalty after that.'
  ] },
  { id: 'hr', title: 'HR and supervision', body: [
    'HR supports the team: leave, onboarding, clearing blockers, payments and welfare.',
    'HR must be respectful. Rudeness, slowing work down, extra meetings to look busy, or overruling an expert\'s work are not allowed.',
    'HR can make suggestions on work but cannot decide an expert\'s output. HR is measured by these rules too.'
  ] },
  { id: 'skills', title: 'Several skills, several projects', body: [
    'The admin can give one person several skills or projects, and several people one skill or project.',
    'At the end of each month the AI checks people with more than one skill. If the load is hurting their work, it suggests which skill to focus on and can pause the other for a month.',
    'If you do well with that focus, the paused skill can come back the next month.'
  ] },
  { id: 'leave', title: 'Leave and holidays', body: [
    'HR or the admin turns on leave or holiday for a set number of days.',
    'While you are away, a teammate with the same skill is given your work automatically, and client messages go to them.',
    'Your time and score are paused while you are away.'
  ] },
  { id: 'pay', title: 'Bonuses, raises and the Dubai trip', body: [
    'Monthly bonus: from 10% to 60% of your monthly salary, based on your turnaround time and quality.',
    'Monthly raise: up to 5% salary increase based on that month\'s performance.',
    'End of year: the 2 best team members win a trip to Dubai, and each can bring one person with them.',
    'Bonuses and raises are worked out by the AI and approved by the admin.'
  ] },
  { id: 'exit', title: 'Warnings and letting someone go', body: [
    'If a piece is not delivered for 3 days in a row and nothing was holding you back (you didn\'t ask questions, or your questions were answered fast, and you had what you needed), the AI prepares a letter of termination.',
    'The same can happen if someone is seriously behind after a month of focus, especially when it is affecting how clients feel.',
    'The admin reads the full report and decides. Nothing is sent without the admin\'s approval.',
    'If the decision is final, the letter is emailed to you and your login is closed. The app shows the reason.'
  ] },
  { id: 'final', title: 'Final say', body: [
    'The admin has the final say on work, scores, rewards and decisions. If you think something is unfair, message the admin with the facts.'
  ] }
];
const short = (id) => { const s = SECTIONS.find((x) => x.id === id); return s ? `${s.title}: ${s.body.join(' ')}` : ''; };
const TOPICS = {
  meetings: short('meetings'), exit: short('exit'), pay: short('pay'), leave: short('leave'), score: short('score') + ' ' + short('time'),
  hr: short('hr'), review: short('review'), skills: short('skills')
};
// every section by id (used by the workers' AI for questions the short topics above don't cover)
const ALL = { ...TOPICS }; SECTIONS.forEach((x) => { if (!ALL[x.id]) ALL[x.id] = short(x.id); });
module.exports = { VERSION, SECTIONS, TOPICS, ALL };
