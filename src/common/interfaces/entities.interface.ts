/** Columns shared by every persisted entity. */
export interface IBaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

/** Optional personal details attached to a user. */
export interface IProfile {
  id: string;
  userId: string;
  firstName?: string | null;
  lastName?: string | null;
  mobilePhone?: string | null;
}

/** A registered account; the password hash is never part of this shape. */
export interface IUser {
  id: string;
  username: string;
  email: string;
  isActive: boolean;
  profile?: IProfile | null;
}

/** A single user or assistant message in a chat session. */
export interface IChatMessage {
  sender: 'user' | 'assistant';
  text: string;
  citations?: string[];
  timestamp: string;
}

/** A saved conversation and its messages. */
export interface IChatSession {
  id: string;
  userId: string;
  title: string;
  messages: IChatMessage[];
}

/** A document passage retrieved by the AI service as evidence for an answer. */
export interface IRetrievedPassage {
  content: string;
  metadata: {
    source?: string;
    section?: string;
    [key: string]: unknown;
  };
  score?: number | null;
}

/** Answer returned by the AI service, with citations and supporting passages. */
export interface IRagResponse {
  question: string;
  answer: string;
  citations: string[];
  retrieved_passages: IRetrievedPassage[];
  sessionId?: string;
}

/** Result of a document indexing run. */
export interface IIndexResponse {
  status: string;
  indexed_chunks: number;
  message: string;
}

/** Claims carried inside an issued access token. */
export interface IAuthTokenPayload {
  accessToken: string;
  expiresIn: number;
}

/** Response for sign-up and sign-in: the user plus an access token. */
export interface ISignInResponse {
  message: string;
  user: IUser;
  token: IAuthTokenPayload;
}
