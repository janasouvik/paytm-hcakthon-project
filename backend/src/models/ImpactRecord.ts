import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IImpactSnapshot {
  successRate: number;
  gtv: number;
  mdrCost: number;
  netProceeds: number;
  txCount: number;
}

export interface IImpactRecord extends Document {
  merchantId: Types.ObjectId;
  growthActionId: Types.ObjectId;
  actionTitle: string;
  targetChannel: string;
  baselinePeriod: string;
  postPeriod: string;
  baselineMetrics: IImpactSnapshot;
  currentMetrics: IImpactSnapshot;
  deltas: {
    successRateDeltaPct: number;
    gtvDeltaInr: number;
    estimatedCostSavingsInr: number;
    netProceedsDeltaInr: number;
  };
  attributionNotes: string;
  isSimulated: boolean;
  createdAt: Date;
}

const ImpactSnapshotSchema = new Schema<IImpactSnapshot>(
  {
    successRate: { type: Number, required: true },
    gtv: { type: Number, required: true },
    mdrCost: { type: Number, required: true },
    netProceeds: { type: Number, required: true },
    txCount: { type: Number, required: true },
  },
  { _id: false }
);

const ImpactRecordSchema = new Schema<IImpactRecord>(
  {
    merchantId: { type: Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
    growthActionId: { type: Schema.Types.ObjectId, ref: 'GrowthAction', required: true },
    actionTitle: { type: String, required: true },
    targetChannel: { type: String, default: 'ALL' },
    baselinePeriod: { type: String, required: true },
    postPeriod: { type: String, required: true },
    baselineMetrics: { type: ImpactSnapshotSchema, required: true },
    currentMetrics: { type: ImpactSnapshotSchema, required: true },
    deltas: {
      successRateDeltaPct: { type: Number, required: true },
      gtvDeltaInr: { type: Number, required: true },
      estimatedCostSavingsInr: { type: Number, required: true },
      netProceedsDeltaInr: { type: Number, required: true },
    },
    attributionNotes: { type: String, required: true },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const ImpactRecord = mongoose.model<IImpactRecord>('ImpactRecord', ImpactRecordSchema);
