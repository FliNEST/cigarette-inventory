import clientPromise from './config.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const client = await clientPromise;
    const db = client.db('cigarette_inventory');
    const records = await db.collection('records')
      .find({})
      .sort({ date: -1, timestamp: -1 })
      .limit(100)
      .toArray();
    res.status(200).json(records);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}