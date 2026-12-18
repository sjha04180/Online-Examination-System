const AppError = require('../utils/AppError');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const Exam = require('../models/Exam');
const {id} = require('./authoringRules');
const {gradeObjectiveAttempt} = require('./objectiveGrading');

// Server-only integration point. Invoke after the Attempt module has finalized
// submission and stopped accepting candidate writes. Results owns final score
// publication and descriptive marks. Safe to repeat for the same saved answers.
async function gradeSubmittedAttempt(attemptId, {session = null} = {}) {
  const attempt = await Attempt.findById(id(attemptId)).session(session).lean();
  if (!attempt) throw new AppError('Attempt not found',404);
  if (!['submitted','auto_submitted'].includes(attempt.status)) throw new AppError('Attempt must be submitted before grading',409);
  const exam = await Exam.findById(attempt.exam).select('+gradingBlueprint').session(session).lean();
  if (!exam?.gradingBlueprint?.length) throw new AppError('Exam is missing a grading snapshot',409);
  const filter = {attempt:attempt._id,exam:attempt.exam,candidate:attempt.candidate};
  const answers = await Answer.find(filter).session(session).lean();
  const result = gradeObjectiveAttempt(exam.gradingBlueprint,answers);
  const answerIds = new Map(answers.map(a=>[String(a.question),a._id]));
  const updates = result.items.filter(item=>!item.requiresManual && answerIds.has(item.question)).map(item=>({
    updateOne:{filter:{...filter,_id:answerIds.get(item.question)},update:{$set:{
      isCorrect:item.isCorrect, marksAwarded:item.marksAwarded || 0, evaluatedAt:new Date()
    }}}
  }));
  if (updates.length) await Answer.bulkWrite(updates,{ordered:true,session});
  return result;
}
module.exports = {gradeSubmittedAttempt};
