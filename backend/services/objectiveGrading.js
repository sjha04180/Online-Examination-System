const {round} = require('./authoringRules');
const normalized = (v) => typeof v === 'string' ? v.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase() : '';
function gradeQuestion(q, response = {}) {
  if (q.type === 'descriptive') return {isCorrect:null,marksAwarded:null,requiresManual:true};
  if (!['short_answer','mcq','true_false'].includes(q.type)) throw new TypeError('Unknown question type');
  const text = normalized(response.textResponse);
  const selections = Array.isArray(response.selectedOptionIndexes) ? response.selectedOptionIndexes : [];
  if (q.type === 'short_answer' ? !text : !selections.length) return {isCorrect:null,marksAwarded:0,requiresManual:false};
  const correct = (q.options || []).flatMap((o,i)=>o.isCorrect ? [i] : []);
  const chosen = new Set(selections);
  const isCorrect = q.type === 'short_answer' ? text === normalized(q.correctAnswer)
    : correct.length > 0 && chosen.size === selections.length && chosen.size === correct.length && correct.every(i=>chosen.has(i));
  return {isCorrect,marksAwarded:isCorrect ? q.marks : -(q.negativeMarks || 0),requiresManual:false};
}
function gradeObjectiveAttempt(snapshot, savedAnswers) {
  if (!Array.isArray(snapshot) || !snapshot.length) throw new TypeError('This exam has no grading blueprint');
  const answers = new Map(savedAnswers.map(a=>[String(a.question),a]));
  const items = snapshot.map(q=>({question:String(q.question),...gradeQuestion(q,answers.get(String(q.question)))}));
  const objectiveSubtotal = round(items.reduce((sum,i)=>sum+(i.marksAwarded ?? 0),0));
  return {items,objectiveSubtotal,manualPending:items.filter(i=>i.requiresManual).length};
}
function candidateBlueprint(snapshot) {
  return snapshot.map(q=>({question:q.question,order:q.order,title:q.title,prompt:q.prompt,type:q.type,marks:q.marks,
    negativeMarks:q.negativeMarks,options:q.options.map(o=>({text:o.text}))}));
}
module.exports={gradeQuestion,gradeObjectiveAttempt,candidateBlueprint};
