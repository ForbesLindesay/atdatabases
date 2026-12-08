#! /usr/bin/env node

import {getCommandLineInterface} from '@databases/migrations-base';
import PostgresCommandLineConfig from './PostgresCommandLineConfig';

getCommandLineInterface(PostgresCommandLineConfig)(process.argv.slice(2));
