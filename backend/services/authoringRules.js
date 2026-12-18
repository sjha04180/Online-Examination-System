const AppError = require('../utils/AppError');
const types = ['mcq','true_false','short_answer','descriptive'];
const difficulties = ['easy','medium','hard'];
const bad = (message) => { throw new AppError(message, 400); };
const str = (v, label, max, required = false) => {
  if (typeof v !== 'string' || v.trim().length > max || (required && !v.trim())) bad('Invalid ' + label);
  return v.trim();
};
function number(v, label, min, max, integer = false) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max || (integer && !Number.isInteger(v))) bad('Invalid ' + label);
  return v;
}
const marks = (v, name, min = 0) => {
  number(v, name, min, 10000);
  if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-7) bad(name + ' allows at most two decimal places');
  return v;
};
const round = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const id = (v) => {
  if (typeof v !== 'string' || !/^[a-f\d]{24}$/i.test(v)) bad('Invalid resource ID');
  return v.toLowerCase();
};
function questionInput(b) {
  const type = b.type ?? 'mcq', difficulty = b.difficulty ?? 'medium';
  if (!types.includes(type) || !difficulties.includes(difficulty)) bad('Invalid question type or difficulty');
  const value = marks(b.marks ?? 1, 'marks', 0.01);
  const negativeMarks = marks(b.negativeMarks ?? 0, 'penalty');
  if (negativeMarks > value || (type === 'descriptive' && negativeMarks)) bad('Invalid penalty for question');
  let options = [], correctAnswer = '';
  if (type === 'mcq' || type === 'true_false') {
    if (!Array.isArray(b.options) || b.options.length < 2 || b.options.length > (type === 'true_false' ? 2 : 8)) bad('Supply valid answer choices');
    options = b.options.map(o => {
      if (!o || typeof o.isCorrect !== 'boolean') bad('Choose the correct option(s)');
      return {text:str(o.text, 'option text', 500, true), isCorrect:o.isCorrect};
    });
    if (new Set(options.map(o=>o.text.toLowerCase())).size !== options.length || !options.some(o=>o.isCorrect)) bad('Choices must be distinct and have a correct answer');
    if (type === 'true_false' && (options.filter(o=>o.isCorrect).length !== 1 || !['false,true','true,false'].includes(options.map(o=>o.text.toLowerCase()).join(',')))) bad('Provide True and False with exactly one correct answer');
  } else if (type === 'short_answer') {
    correctAnswer = str(b.correctAnswer, 'expected answer', 1000, true);
  }
  if (!Array.isArray(b.tags ?? []) || (b.tags ?? []).length > 12) bad('Supply at most 12 tags');
  return { title:str(b.title, 'title', 200, true), prompt:str(b.prompt, 'prompt', 8000, true),
    subject:str(b.subject ?? 'General', 'subject', 100, true), category:str(b.category ?? 'General', 'category', 100, true),
    type, difficulty, marks:value, negativeMarks, options, correctAnswer,
    tags:[...new Set((b.tags ?? []).map(t=>str(t, 'tag', 50, true)))] };
}
function examInput(b) {
  if (!Array.isArray(b.questions) || !b.questions.length || b.questions.length > 100) bad('Select between 1 and 100 questions');
  const questions = b.questions.map((q,i)=>{
    if (!q || typeof q !== 'object') bad('Invalid blueprint entry');
    return {question:id(q.question),order:i+1,marksOverride:q.marksOverride == null ? null : marks(q.marksOverride,'mark override',0.01)};
  });
  if (new Set(questions.map(q=>q.question)).size !== questions.length) bad('Select each question only once');
  return {title:str(b.title,'title',200,true),description:str(b.description??'','description',5000),subject:str(b.subject??'General','subject',100,true),
    durationMinutes:number(b.durationMinutes,'duration',1,1440,true),passingMarks:marks(b.passingMarks??0,'passing marks'),questions};
}
function buildBlueprint(data, questions) {
  const source = new Map(questions.map(q=>[String(q._id),q]));
  const snapshot = data.questions.map(entry=>{
    const q = source.get(entry.question);
    if (!q) bad('One or more questions are unavailable');
    const awarded = entry.marksOverride ?? q.marks;
    if (q.negativeMarks > awarded) bad('Mark override cannot be below the question penalty');
    return {question:entry.question,order:entry.order,title:q.title,prompt:q.prompt,type:q.type,
      marks:awarded,negativeMarks:q.negativeMarks || 0,correctAnswer:q.correctAnswer || '',
      options:(q.options || []).map(o=>({text:o.text,isCorrect:o.isCorrect}))};
  });
  const totalMarks = round(snapshot.reduce((sum,q)=>sum+q.marks,0));
  if (data.passingMarks > totalMarks) bad('Passing marks cannot exceed total marks');
  return {...data,totalMarks,gradingBlueprint:snapshot};
}
module.exports={questionInput,examInput,buildBlueprint,id,types,difficulties,round};
