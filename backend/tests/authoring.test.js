const test = require('node:test');
const assert = require('node:assert/strict');
const {questionInput,examInput,buildBlueprint} = require('../services/authoringRules');
const {gradeQuestion,gradeObjectiveAttempt,candidateBlueprint} = require('../services/objectiveGrading');

const id = '123456789012345678901234';
const mcq = {_id:id, ...questionInput({title:'Test',prompt:'Pick the prime numbers', marks:3,negativeMarks:0.5,
  options:[{text:'2',isCorrect:true},{text:'3',isCorrect:true},{text:'4',isCorrect:false}]})};
const draft = (questions=[{question:id,marksOverride:4}],passingMarks=3) => examInput({title:'Midterm',durationMinutes:60,passingMarks,questions});

test('question validation rejects empty, duplicate or unkeyed options and oversized penalty',()=>{
  const base={title:'Q',prompt:'P'};
  for (const options of [[],[{text:'A',isCorrect:true},{text:'a',isCorrect:false}],[{text:'A',isCorrect:false},{text:'B',isCorrect:false}]]) {
    assert.throws(()=>questionInput({...base,options}),{statusCode:400});
  }
  assert.throws(()=>questionInput({...base,type:'descriptive',negativeMarks:0.5}),{statusCode:400});
  assert.throws(()=>questionInput({...base,type:'short_answer',correctAnswer:'x',marks:1,negativeMarks:2}),{statusCode:400});
  assert.equal(questionInput({...base,type:'descriptive',category:'Essay'}).category,'Essay');
});
test('blueprint rejects missing and duplicate questions and invalid passing marks',()=>{
  assert.throws(()=>draft([{question:id},{question:id}]),{statusCode:400});
  assert.throws(()=>buildBlueprint(draft(),[]),{statusCode:400});
  assert.throws(()=>buildBlueprint(draft([{question:id,marksOverride:1}]),[mcq]),{statusCode:400});
  assert.throws(()=>buildBlueprint(draft([{question:id,marksOverride:0.1}],0),[mcq]),{statusCode:400});
});
test('blueprint keeps stable marks and keys after source edits',()=>{
  const q=structuredClone(mcq);
  const {totalMarks,gradingBlueprint}=buildBlueprint(draft(),[q]);
  q.options[0].isCorrect=false;
  assert.equal(totalMarks,4);
  assert.equal(gradeQuestion(gradingBlueprint[0],{selectedOptionIndexes:[1,0]}).marksAwarded,4);
  const sanitized=candidateBlueprint(gradingBlueprint);
  assert.equal(sanitized[0].options[0].text,'2');
  assert.doesNotMatch(JSON.stringify(sanitized),/isCorrect|correctAnswer/);
});
test('objective grading handles exact sets, duplicates, blanks, penalties and manual entries',()=>{
  const {gradingBlueprint}=buildBlueprint(draft(),[mcq]);
  const q=gradingBlueprint[0];
  for (const selectedOptionIndexes of [[0],[0,0,1],[0,1,2],[-1,0],[0,'1']]) {
    assert.deepEqual(gradeQuestion(q,{selectedOptionIndexes}),{isCorrect:false,marksAwarded:-0.5,requiresManual:false});
  }
  assert.equal(gradeQuestion(q).marksAwarded,0);
  assert.equal(gradeQuestion({...q,type:'short_answer',correctAnswer:'New Delhi'},{textResponse:' new  DELHI '}).marksAwarded,4);
  assert.equal(gradeQuestion({...q,type:'true_false',options:[{isCorrect:true},{isCorrect:false}]},{selectedOptionIndexes:[0]}).marksAwarded,4);
  const result=gradeObjectiveAttempt([q,{...q,question:'manual',type:'descriptive'}],[{question:id,selectedOptionIndexes:[0,1]}]);
  assert.equal(result.manualPending,1);
  assert.equal(result.items[1].marksAwarded,null);
  assert.equal(result.objectiveSubtotal,4);
});
