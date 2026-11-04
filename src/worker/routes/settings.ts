import { Hono } from 'hono';
import { getAutomation, setAutomation } from '../db/automation';
import type { Env } from '../env';
import { jsonBody } from './context';

const settings = new Hono<{ Bindings: Env }>();

settings.get('/automation', async (c) => c.json(await getAutomation(c.env.DB)));
settings.patch('/automation', async (c) => c.json(await setAutomation(c.env.DB, await jsonBody(c))));

export default settings;
