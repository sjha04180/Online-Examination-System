const mongoose = require('mongoose');

const questionOptionSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Option text is required'],
      trim: true,
    },
    isCorrect: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Question title is required'],
      trim: true,
      maxlength: [200, 'Question title cannot exceed 200 characters'],
    },
    prompt: {
      type: String,
      required: [true, 'Question prompt is required'],
      trim: true,
    },
    type: {
      type: String,
      enum: ['mcq', 'true_false', 'short_answer', 'descriptive'],
      default: 'mcq',
    },
    options: {
      type: [questionOptionSchema],
      default: [],
    },
    correctAnswer: {
      type: String,
      trim: true,
      default: '',
    },
    marks: {
      type: Number,
      required: true,
      min: [0, 'Marks cannot be negative'],
      default: 1,
    },
    negativeMarks: {
      type: Number,
      min: [0, 'Negative marks cannot be negative'],
      default: 0,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    subject: {
      type: String,
      trim: true,
      default: 'General',
      index: true,
    },
    category: { type: String, trim: true, default: 'General' },
    archivedAt: { type: Date, default: null },
    tags: {
      type: [String],
      default: [],
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    // Ownership: Examiner or Admin who authored this question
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

module.exports = mongoose.model('Question', questionSchema);
