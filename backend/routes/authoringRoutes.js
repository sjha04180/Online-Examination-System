const express = require('express');
const AppError = require('../utils/AppError');
const run = require('../utils/asyncHandler');
const Question = require('../models/Question');
const Exam = require('../models/Exam');
const {protect} = require('../middleware/authMiddleware');
const {authorize} = require('../middleware/roleMiddleware');
const {id,questionInput,examInput,buildBlueprint,difficulties,types} = require('../services/authoringRules');

const router = express.Router();
router.use(protect, authorize('admin','examiner'));
const owner = req => req.user.role === 'admin' ? {} : {createdBy:req.user._id};
const row = req => ({_id:id(req.params.id),...owner(req)});
const ok = (res,data,status=200,extra={}) => res.status(status).json({success:true,data,...extra});
const missing = () => { throw new AppError('Resource not found',404); };
const publicExam = doc => {
  const data = doc.toObject ? doc.toObject() : {...doc};
  delete data.gradingBlueprint;
  return data;
};
async function listing(req, res, Model, filter) {
  const raw = req.query.page ?? '1';
  if (typeof raw !== 'string' || !/^[1-9]\d{0,4}$/.test(raw)) throw new AppError('Invalid page',400);
  const page = Number(raw), size = 50;
  const [items, total] = await Promise.all([Model.find(filter).sort({updatedAt:-1,_id:-1}).skip((page-1)*size).limit(size).lean(),Model.countDocuments(filter)]);
  return ok(res,items,200,{pagination:{page,total,hasNext:page*size < total}});
}
router.get('/questions',run(async(req,res)=>{
  const filter = {...owner(req),archivedAt:null};
  for (const [key,values] of [['difficulty',difficulties],['type',types],['category',null],['subject',null]]) {
    const v = req.query[key];
    if (v === undefined) continue;
    if (typeof v !== 'string' || !v.trim() || v.length>100 || (values && !values.includes(v))) throw new AppError('Invalid '+key,400);
    filter[key]=v;
  }
  const search = req.query.q;
  if (search !== undefined) {
    if (typeof search !== 'string' || search.length > 100) throw new AppError('Invalid search',400);
    const pattern = search.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if (pattern) filter.$or = [{title:{$regex:pattern,$options:'i'}},{prompt:{$regex:pattern,$options:'i'}}];
  }
  return listing(req,res,Question,filter);
}));
router.post('/questions',run(async(req,res)=>ok(res,await Question.create({...questionInput(req.body||{}),createdBy:req.user._id}),201)));
router.get('/questions/:id',run(async(req,res)=>ok(res,(await Question.findOne({...row(req),archivedAt:null})) || missing())));
router.put('/questions/:id',run(async(req,res)=>ok(res,(await Question.findOneAndUpdate({...row(req),archivedAt:null},{$set:questionInput(req.body||{})},{new:true,runValidators:true})) || missing())));
router.delete('/questions/:id',run(async(req,res)=>{
  const changed = await Question.findOneAndUpdate({...row(req),archivedAt:null},{$set:{archivedAt:new Date()}});
  if (!changed) missing();
  res.status(204).end();
}));
async function blueprint(req) {
  const data = examInput(req.body||{});
  const questions = await Question.find({_id:{$in:data.questions.map(q=>q.question)},...owner(req),archivedAt:null}).lean();
  return buildBlueprint(data,questions);
}
router.get('/exams',run((req,res)=>listing(req,res,Exam,owner(req))));
router.get('/exams/:id',run(async(req,res)=>ok(res,(await Exam.findOne(row(req))) || missing())));
router.post('/exams',run(async(req,res)=>ok(res,publicExam(await Exam.create({...await blueprint(req),createdBy:req.user._id,status:'draft'})),201)));
router.put('/exams/:id',run(async(req,res)=>{
  const current = await Exam.findOne(row(req)).lean();
  if (!current) missing();
  if (current.status !== 'draft') throw new AppError('Only draft exams are editable',409);
  const doc = await Exam.findOneAndUpdate({...row(req),status:'draft',updatedAt:current.updatedAt},{$set:await blueprint(req)},{new:true,runValidators:true});
  if (!doc) throw new AppError('Exam changed; refresh before editing',409);
  return ok(res,publicExam(doc));
}));
module.exports=router;
