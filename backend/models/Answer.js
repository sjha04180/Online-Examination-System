const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    attempt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attempt',
      required: true,
      index: true,
    },
    exam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      required: true,
      index: true,
    },
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true,
    },
    // Ownership: Candidate who submitted this answer
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    selectedOptionIndexes: {
      type: [Number],
      default: [],
    },
    textResponse: {
      type: String,
      trim: true,
      default: '',
    },
    isCorrect: {
      type: Boolean,
      default: null,
    },
    // Objective items can carry a wrong-answer penalty.
    marksAwarded: {
      type: Number,
      default: 0,
    },
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
    feedback: {
      type: String,
      trim: true,
      maxlength: [2000, 'Feedback cannot exceed 2000 characters'],
      default: '',
    },
    reviewStatus: {
      type: String,
      enum: ['auto_graded', 'pending_review', 'reviewed'],
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

answerSchema.index({ attempt: 1, question: 1 }, { unique: true });

module.exports = mongoose.model('Answer', answerSchema);
