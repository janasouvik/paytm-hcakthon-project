import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAIMessage {
  role: 'user' | 'assistant';
  content: string;
  keyFindings?: string[];
  structuredRecommendations?: Array<{
    title: string;
    problemIdentified: string;
    supportingEvidence: string[];
    rootCauseHypothesis: string;
    recommendedAction: string;
    targetChannel: string;
    estimatedImpact: {
      successRateLiftPct: number;
      monthlyNetGainInr: number;
      mdrSavingsInr: number;
      summary: string;
    };
    confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    approvalRequired: boolean;
    uncertaintyNotes: string;
  }>;
  uncertaintyAndLimitations?: string;
  providerUsed?: string;
  createdAt: Date;
}

export interface IAIConversation extends Document {
  merchantId: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  messages: IAIMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const AIMessageSchema = new Schema<IAIMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    keyFindings: [{ type: String }],
    structuredRecommendations: [{ type: Schema.Types.Mixed }],
    uncertaintyAndLimitations: { type: String },
    providerUsed: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AIConversationSchema = new Schema<IAIConversation>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    messages: [AIMessageSchema],
  },
  { timestamps: true }
);

export const AIConversation = mongoose.model<IAIConversation>('AIConversation', AIConversationSchema);
