import type {SqlQuery} from '@databases/sql';
import {Lock} from '@databases/lock';
import Factory, {
  ConnectionFactory,
  Disposable,
  TransactionFactory,
  TransactionParentContext,
} from './Factory';
import Driver from './Driver';
import QueryableType from './QueryableType';
import BaseTransaction from './BaseTransaction';
import BaseConnection from './BaseConnection';
import BaseConnectionPool, {PoolOptions} from './BaseConnectionPool';
import StreamSource from './types/StreamSource';
import {MultipleResultsFoundError, NoResultFoundError} from './errors';

export type {StreamSource, Lock};

export type {SqlQuery, PoolOptions};

export type {
  Driver,
  Disposable,
  QueryableType,
  TransactionParentContext,
  TransactionFactory,
  ConnectionFactory,
  Factory,
};
export {
  BaseTransaction,
  BaseConnection,
  BaseConnectionPool,
  NoResultFoundError,
  MultipleResultsFoundError,
};
