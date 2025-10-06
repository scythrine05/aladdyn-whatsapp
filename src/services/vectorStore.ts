import { DataAPIClient } from '@datastax/astra-db-ts';
import OpenAI from 'openai';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { createLogger } from '../utils/logger.js';

const logger = createLogger({ service: 'vector-store' });

type SimilarityMetric = 'dot_product' | 'cosine' | 'euclidean';

const {
  ASTRA_DB_NAMESPACE,
  ASTRA_DB_COLLECTION,
  ASTRA_DB_API_ENDPOINT,
  ASTRA_DB_APPLICATION_TOKEN,
  OPENAI_API_KEY,
} = process.env;

let openai: OpenAI;
let client: DataAPIClient;
let db: any;

// Initialize OpenAI and AstraDB clients
export const initializeVectorStore = () => {
  logger.info(`Checking environment variables...`);
  logger.info(`OPENAI_API_KEY: ${OPENAI_API_KEY ? 'SET' : 'NOT SET'}`);
  logger.info(`ASTRA_DB_API_ENDPOINT: ${ASTRA_DB_API_ENDPOINT ? 'SET' : 'NOT SET'}`);
  logger.info(`ASTRA_DB_APPLICATION_TOKEN: ${ASTRA_DB_APPLICATION_TOKEN ? 'SET' : 'NOT SET'}`);
  logger.info(`ASTRA_DB_NAMESPACE: ${ASTRA_DB_NAMESPACE || 'NOT SET'}`);
  logger.info(`ASTRA_DB_COLLECTION: ${ASTRA_DB_COLLECTION || 'NOT SET'}`);
  
  if (!OPENAI_API_KEY) {
    logger.warn('OPENAI_API_KEY is not set - vector store will not work');
    return false;
  }
  if (!ASTRA_DB_APPLICATION_TOKEN || !ASTRA_DB_API_ENDPOINT) {
    logger.warn('AstraDB credentials are not set - vector store will not work');
    return false;
  }

  try {
    logger.info('Initializing OpenAI client...');
    openai = new OpenAI({ apiKey: OPENAI_API_KEY });
    
    logger.info('Initializing AstraDB client...');
    client = new DataAPIClient(ASTRA_DB_APPLICATION_TOKEN);
    
    logger.info(`Connecting to AstraDB: ${ASTRA_DB_API_ENDPOINT}`);
    // Use keyspace instead of namespace for AstraDB v5+
    db = client.db(ASTRA_DB_API_ENDPOINT, { 
      keyspace: ASTRA_DB_NAMESPACE || null
    });

    logger.info('Vector store initialized successfully');
    return true;
  } catch (error) {
    logger.error('Failed to initialize vector store:', error);
    if (error instanceof Error) {
      logger.error('Error details:', error.message);
      logger.error('Stack:', error.stack);
    }
    return false;
  }
};

// Create collection if it doesn't exist
export const createCollection = async (
  similarityMetric: SimilarityMetric = 'dot_product'
) => {
  try {
    const res = await db.createCollection(ASTRA_DB_COLLECTION, {
      vector: {
        dimension: 1536,
        metric: similarityMetric,
      },
    });
    logger.info('Collection created successfully');
    return res;
  } catch (error: any) {
    if (error.message?.includes('already exists')) {
      logger.info('Collection already exists, continuing...');
    } else {
      throw error;
    }
  }
};

// Store website data with embeddings
export const storeWebsiteData = async (
  websiteId: string,
  websiteUrl: string,
  scrapedContent: string
) => {
  if (!db) {
    throw new Error('Vector store not initialized. Please set AstraDB environment variables.');
  }
  
  const collection = await db.collection(ASTRA_DB_COLLECTION);
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 512,
    chunkOverlap: 100,
  });

  logger.info(`Starting to store data for website: ${websiteUrl}`);

  // Check if URL already exists
  const existing = await collection.findOne({ website_id: websiteId });
  if (existing) {
    logger.info(`Website ${websiteId} already processed, skipping...`);
    return { skipped: true, reason: 'already exists' };
  }

  const chunks = await splitter.splitText(scrapedContent);
  let insertedCount = 0;

  for (const chunk of chunks) {
    try {
      const embedding = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: chunk,
        encoding_format: 'float',
      });

      const vector = embedding.data?.[0]?.embedding;
      if (!vector) {
        throw new Error('Failed to generate embedding vector');
      }

      // Retry logic for database insertion
      let retries = 3;
      while (retries > 0) {
        try {
          await collection.insertOne({
            $vector: vector,
            text: chunk,
            website_id: websiteId,
            website_url: websiteUrl,
            created_at: new Date().toISOString(),
          });
          break;
        } catch (error: any) {
          retries--;
          if (retries === 0) throw error;
          logger.warn(`Retrying insertion... (${3 - retries}/3)`);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
      insertedCount++;

      // Add delay between insertions to prevent overload
      await new Promise((resolve) => setTimeout(resolve, 200));
    } catch (error) {
      logger.error(`Error processing chunk: ${error}`);
      continue;
    }
  }

  logger.info(`Inserted ${insertedCount} chunks for ${websiteUrl}`);
  return { inserted: insertedCount };
};

// Search for similar content
export const searchSimilarContent = async (query: string, websiteId?: string) => {
  if (!db) {
    throw new Error('Vector store not initialized. Please set AstraDB environment variables.');
  }
  
  const collection = await db.collection(ASTRA_DB_COLLECTION);

  // Create embedding for the query
  const embedding = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: query,
    encoding_format: 'float',
  });

  const queryVector = embedding.data?.[0]?.embedding;
  if (!queryVector) {
    throw new Error('Failed to generate query embedding vector');
  }

  // Search for similar vectors
  const filter = websiteId ? { website_id: websiteId } : {};
  
  const results = await collection
    .find(filter, {
      sort: { $vector: queryVector },
      limit: 5,
      includeSimilarity: true,
    })
    .toArray();

  return results;
};

// Generate chat response
export const generateChatResponse = async (
  query: string,
  websiteId: string
) => {
  // Find relevant context
  const relevantDocs = await searchSimilarContent(query, websiteId);
  
  if (relevantDocs.length === 0) {
    return {
      response: "I don't have enough information to answer that question based on the website content.",
      sources: [],
    };
  }

  // Build context from retrieved documents
  const context = relevantDocs
    .map((doc: any) => doc.text)
    .join('\n\n');

  // Generate response using OpenAI
  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `You are a helpful AI assistant for a website. Answer questions based on the following context from the website. If the answer is not in the context, say so politely.\n\nContext:\n${context}`,
      },
      {
        role: 'user',
        content: query,
      },
    ],
    temperature: 0.7,
    max_tokens: 500,
  });

  return {
    response: completion.choices?.[0]?.message?.content || 'No response generated',
    sources: relevantDocs.map((doc: any) => ({
      text: doc.text,
      url: doc.website_url,
      similarity: doc.$similarity,
    })),
  };
};

