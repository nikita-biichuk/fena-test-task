// Public surface of the admin module.
/** The admin area under `/api/admin`: every route behind the admin guard, built on other modules' services. Loaded by the api. */
export { AdminModule } from './admin.module';
/** Where Bull Board is served inside the API. */
export { QUEUES_BOARD_PATH } from './queues-board';
