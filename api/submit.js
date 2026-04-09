import clientPromise from './config.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { date, items } = req.body;
    if (!date || !items || items.length === 0) {
      return res.status(400).json({ error: 'Missing date or items' });
    }

    const client = await clientPromise;
    const db = client.db('cigarette_inventory');
    const session = client.startSession();

    await session.withTransaction(async () => {
      let totalSoldPrice = 0;
      let totalStockValue = 0;
      const recordItems = [];

      for (const item of items) {
        const product = await db.collection('products').findOne({ name: item.name }, { session });
        if (!product) throw new Error(`Product ${item.name} not found`);
        if (item.sold < 0 || item.sold > product.currentStock) {
          throw new Error(`Invalid sold quantity for ${item.name}`);
        }

        const newStock = product.currentStock - item.sold;
        const subtotal = item.sold * product.price;
        totalSoldPrice += subtotal;
        totalStockValue += newStock * product.price;

        await db.collection('products').updateOne(
          { name: item.name },
          { $set: { currentStock: newStock } },
          { session }
        );

        recordItems.push({
          name: product.name,
          price: product.price,
          sold: item.sold,
          subtotal,
          remainingStock: newStock
        });
      }

      await db.collection('records').insertOne({
        date,
        timestamp: new Date(),
        items: recordItems,
        totalSoldPrice,
        totalStockValue
      }, { session });
    });

    res.status(200).json({ success: true, message: 'Inventory saved successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}