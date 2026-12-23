import {
  InsertTransactionPayload,
  InsertGrabLogPayload,
  InsertTaskPayload,
  InsertSavingGoalPayload,
  InsertSavingRecordPayload
} from '../types';

export const DUMMY_USER_ID = 'user_dummy_123';

export const dummyTransactions: InsertTransactionPayload[] = [
  {
    id: 'tx_1',
    user_id: DUMMY_USER_ID,
    type: 'income',
    amount: 150000,
    category: 'Grab',
    note: 'Pendapatan harian',
    date: '2023-10-01',
  },
  {
    id: 'tx_2',
    user_id: DUMMY_USER_ID,
    type: 'expense',
    amount: 50000,
    category: 'Makan',
    note: 'Makan siang',
    date: '2023-10-01',
  },
  {
    id: 'tx_3',
    user_id: DUMMY_USER_ID,
    type: 'expense',
    amount: 20000,
    category: 'Bensin',
    note: 'Pertamax',
    date: '2023-10-02',
  },
  {
    id: 'tx_4',
    user_id: DUMMY_USER_ID,
    type: 'income',
    amount: 200000,
    category: 'Grab',
    note: 'Gacor',
    date: '2023-10-02',
  }
];

export const dummyGrabLogs: InsertGrabLogPayload[] = [
  {
    id: 'gl_1',
    user_id: DUMMY_USER_ID,
    date: '2023-10-01',
    net_income: 150000,
    tips: 20000,
    fuel_cost: 30000,
    note: 'Cuaca cerah',
  },
  {
    id: 'gl_2',
    user_id: DUMMY_USER_ID,
    date: '2023-10-02',
    net_income: 200000,
    tips: 0,
    fuel_cost: 20000,
    note: 'Banyak orderan fiktif, tapi aman',
  }
];

export const dummyTasks: InsertTaskPayload[] = [
  {
    id: 'task_1',
    user_id: DUMMY_USER_ID,
    title: 'Ganti Oli Motor',
    is_completed: false,
    expires_at: '2023-10-15',
    reminder_advance: 2,
  },
  {
    id: 'task_2',
    user_id: DUMMY_USER_ID,
    title: 'Bayar Pajak Tahunan',
    is_completed: true,
    expires_at: '2023-10-05',
    reminder_advance: 7,
  }
];

export const dummySavingGoals: InsertSavingGoalPayload[] = [
  {
    id: 'sg_1',
    user_id: DUMMY_USER_ID,
    title: 'Beli Ban Baru',
    target_amount: 500000,
    source: 'Sisihan Harian',
    target_date: '2023-12-01',
    frequency: 'daily',
    notes: 'Ban belakang udah botak',
  },
  {
    id: 'sg_2',
    user_id: DUMMY_USER_ID,
    title: 'Servis Besar',
    target_amount: 1500000,
    source: 'Bonus Grab',
    target_date: '2024-01-01',
    frequency: 'monthly',
    notes: 'Persiapan tahun baru',
  }
];

export const dummySavingRecords: InsertSavingRecordPayload[] = [
  {
    id: 'sr_1',
    user_id: DUMMY_USER_ID,
    saving_goal_id: 'sg_1',
    amount: 50000,
    date: '2023-10-01',
  },
  {
    id: 'sr_2',
    user_id: DUMMY_USER_ID,
    saving_goal_id: 'sg_1',
    amount: 50000,
    date: '2023-10-02',
  }
];

import {
  insertTransaction,
  insertGrabLog,
  insertTask,
  insertSavingGoal,
  insertSavingRecord
} from '../services/localDb';

export const seedDummyData = async () => {
  try {
    for (const tx of dummyTransactions) {
      await insertTransaction(tx);
    }
    for (const gl of dummyGrabLogs) {
      await insertGrabLog(gl);
    }
    for (const task of dummyTasks) {
      await insertTask(task);
    }
    for (const sg of dummySavingGoals) {
      await insertSavingGoal(sg);
    }
    for (const sr of dummySavingRecords) {
      await insertSavingRecord(sr);
    }
    console.log('✅ Dummy data successfully seeded!');
  } catch (error) {
    console.error('❌ Error seeding dummy data:', error);
  }
};

