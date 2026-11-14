import mongoose from 'mongoose'

export let isConnected = false

export async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/7codearena'
  mongoose.set('strictQuery', true)
  try {
    console.log(`Attempting to connect to MongoDB (${uri.replace(/:([^:@]{3,})@/, ':****@')})...`)
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 })
    isConnected = true
    console.log(`✔ MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`)
    return true
  } catch (err) {
    isConnected = false
    console.warn(`[MongoDB Notice] Database connection not established (${err.message}).`)
    console.warn(`  Active fallback storage enabled using data/db.json so all endpoints function seamlessly.`)
    return false
  }
}
