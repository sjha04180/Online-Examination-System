const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const uri = process.env.AUTHORING_TEST_MONGO_URI;

test('authoring API and persisted objective grading on local MongoDB', {skip:!uri}, async(t)=>{
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(uri)) throw new Error('Use a disposable local MongoDB server, not the shared team database');
  process.env.NODE_ENV='test';
  process.env.JWT_SECRET='disposable-authoring-integration-test';
  const mongoose = require('mongoose');
  const app = require('../server');
  const {signToken} = require('../utils/jwt');
  const User = require('../models/User');
  const Exam = require('../models/Exam');
  const Attempt = require('../models/Attempt');
  const Answer = require('../models/Answer');
  const {gradeSubmittedAttempt} = require('../services/gradeSubmittedAttempt');
  await mongoose.connect(uri,{dbName:'authoring_test_'+randomUUID().replaceAll('-','')});
  t.after(async()=>{await mongoose.connection.dropDatabase();await mongoose.disconnect();});
  const server = app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  if(!server.listening) await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/api/authoring';
  async function actor(role,n) {
    const u=await User.create({role,name:'Test '+n,email:n+'@example.test',password:'dev-test-only'});
    return {id:u.id, token:signToken({id:u.id,role})};
  }
  const [x,y,candidate] = await Promise.all([actor('examiner','x'),actor('examiner','y'),actor('candidate','c')]);
  async function call(method,path,who,body,status) {
    const result=await fetch(url+path,{method,headers:{'Content-Type':'application/json',...(who?{Authorization:'Bearer '+who.token}:{})},body:body?JSON.stringify(body):undefined});
    const payload=result.status===204 ? null : await result.json();
    assert.equal(result.status,status,JSON.stringify(payload));
    return payload;
  }
  const q={title:'Choice [sample]',prompt:'Pick the correct answer',type:'mcq',marks:3,negativeMarks:0.5,category:'Math',difficulty:'hard',
    options:[{text:'One',isCorrect:false},{text:'Two',isCorrect:true}]};
  assert.equal((await call('GET','/questions',x,null,200)).data.length,0);
  await call('GET','/questions',null,null,401);
  await call('POST','/questions',candidate,q,403);
  const item=(await call('POST','/questions',x,q,201)).data;
  const aid=item._id;
  assert.equal((await call('GET','/questions?category=Math&difficulty=hard&q=%5B',x,null,200)).data[0]._id,aid);
  assert.equal((await call('GET','/questions',y,null,200)).data.length,0);
  await call('GET','/questions/'+aid,y,null,404);
  await call('PUT','/questions/'+aid,y,q,404);
  const manuallyGraded=(await call('POST','/questions',x,{title:'Essay',prompt:'Explain your reasoning',type:'descriptive',marks:5},201)).data;
  const body={title:'Draft',durationMinutes:30,passingMarks:4,questions:[{question:aid,marksOverride:4},{question:manuallyGraded._id}]};
  await call('POST','/exams',y,body,400);
  await call('POST','/exams',x,{...body,passingMarks:99},400);
  const draft=(await call('POST','/exams',x,{...body,status:'published',totalMarks:110},201)).data;
  assert.equal(draft.status,'draft');assert.equal(draft.totalMarks,9);assert.equal(draft.gradingBlueprint,undefined);
  assert.equal((await call('GET','/exams/'+draft._id,x,null,200)).data.gradingBlueprint,undefined);
  await call('PUT','/exams/'+draft._id,x,{...body,title:'Updated draft'},200);
  await call('GET','/exams/'+draft._id,candidate,null,403);
  await call('PUT','/questions/'+aid,x,{...q,options:[{text:'One',isCorrect:true},{text:'Two',isCorrect:false}]},200);
  await call('DELETE','/questions/'+aid,x,null,204);
  await call('GET','/questions/'+aid,x,null,404);
  await Exam.updateOne({_id:draft._id},{$set:{status:'published'}});
  await call('PUT','/exams/'+draft._id,x,body,409);
  const attempt=await Attempt.create({exam:draft._id,candidate:candidate.id});
  await assert.rejects(()=>gradeSubmittedAttempt(attempt.id),{statusCode:409});
  await Attempt.updateOne({_id:attempt.id},{$set:{status:'submitted'}});
  const answer=await Answer.create({attempt:attempt.id,exam:draft._id,question:aid,candidate:candidate.id,selectedOptionIndexes:[1]});
  const manual=await Answer.create({attempt:attempt.id,exam:draft._id,question:manuallyGraded._id,candidate:candidate.id,textResponse:'my reasoning'});
  assert.equal((await gradeSubmittedAttempt(attempt.id)).objectiveSubtotal,4);
  assert.equal((await gradeSubmittedAttempt(attempt.id)).manualPending,1);
  assert.equal((await Answer.findById(answer.id)).marksAwarded,4);
  assert.equal((await Answer.findById(manual.id)).evaluatedAt,null);
});
