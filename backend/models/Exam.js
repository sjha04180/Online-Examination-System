const mongoose = require('mongoose');

const examQuestionItemSchema = new mongoose.Schema(
  {
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    order: {
      type: Number,
      min: 1,
      required: true,
    },
    marksOverride: {
      type: Number,
      min: 0,
      default: null,
    },
  },
  { _id: false }
);

const examSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Exam title is required'],
      trim: true,
      maxlength: [200, 'Exam title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    subject: {
      type: String,
      trim: true,
      default: 'General',
      index: true,
    },
    questions: {
      type: [examQuestionItemSchema],
      default: [],
    },
    // Internal snapshot; never include it in a candidate API response.
    gradingBlueprint: { type: [mongoose.Schema.Types.Mixed], select: false, default: undefined },
    durationMinutes: {
      type: Number,
      required: [true, 'Exam duration in minutes is required'],
      min: [1, 'Duration must be at least 1 minute'],
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    passingMarks: {
      type: Number,
      min: 0,
      default: 0,
    },
    scheduledStart: {
      type: Date,
      default: null,
    },
    scheduledEnd: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      index: true,
    },
    allowedCandidates: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    // Ownership: Examiner or Admin who owns/manages the exam
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Exam', examSchema);
