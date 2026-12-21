const mongoose = require('mongoose');

const appealHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['pending', 'under_review', 'approved', 'rejected'],
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      trim: true,
      maxlength: [2000, 'History note cannot exceed 2000 characters'],
      default: '',
    },
  },
  { _id: false }
);

const appealSchema = new mongoose.Schema(
  {
    score: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Score',
      required: true,
      index: true,
    },
    attempt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attempt',
      required: true,
      index: true,
    },
    answer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Answer',
      default: null,
    },
    // Ownership: Candidate who raised the appeal
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: [true, 'Appeal reason is required'],
      trim: true,
      maxlength: [2000, 'Appeal reason cannot exceed 2000 characters'],
    },
    status: {
      type: String,
      enum: ['pending', 'under_review', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    // Examiner or Admin assigned/handling the appeal review
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Resolution notes cannot exceed 2000 characters'],
      default: '',
    },
    adjustedMarks: {
      type: Number,
      default: null,
    },
    statusHistory: {
      type: [appealHistoryEntrySchema],
      default: [],
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

appealSchema.index({ score: 1, answer: 1, status: 1 });

module.exports = mongoose.model('Appeal', appealSchema);
