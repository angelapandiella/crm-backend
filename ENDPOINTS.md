## API Endpoints

Base URL: `/api`

### Auth

| Method | Endpoint        | Access                        | Description                                                    |
| ------ | --------------- | ----------------------------- | -------------------------------------------------------------- |
| `POST` | `/auth/login`   | Public                        | Login with email and password, returns access + refresh tokens |
| `POST` | `/auth/refresh` | Authenticated (refresh token) | Issue a new access + refresh token pair                        |
| `POST` | `/auth/logout`  | Authenticated                 | Invalidate the current refresh token                           |

### Users

| Method   | Endpoint                | Access        | Description                                  |
| -------- | ----------------------- | ------------- | -------------------------------------------- |
| `POST`   | `/users`                | ADMIN         | Create a new user                            |
| `GET`    | `/users`                | ADMIN         | List all users                               |
| `GET`    | `/users/me`             | Authenticated | Get the current authenticated user's profile |
| `GET`    | `/users/:id`            | ADMIN         | Get a user by ID                             |
| `PATCH`  | `/users/:id`            | ADMIN         | Update a user by ID                          |
| `PATCH`  | `/users/:id/reactivate` | ADMIN         | Reactivate a user by ID                      |
| `DELETE` | `/users/:id`            | ADMIN         | Deactivate a user by ID (soft delete)        |

### Clients

| Method   | Endpoint                     | Access                 | Description                                              |
| -------- | ---------------------------- | ---------------------- | -------------------------------------------------------- |
| `POST`   | `/clients`                   | Authenticated          | Create a new client (creator becomes OWNER)              |
| `GET`    | `/clients`                   | Authenticated          | List clients (ADMIN sees all, EDITOR sees assigned only) |
| `GET`    | `/clients/:id`               | Assigned users + ADMIN | Get a client by ID                                       |
| `PATCH`  | `/clients/:id`               | OWNER + ADMIN          | Update a client by ID                                    |
| `DELETE` | `/clients/:id`               | OWNER + ADMIN          | Deactivate a client by ID (soft delete)                  |
| `PATCH`  | `/clients/:id/reactivate`    | OWNER + ADMIN          | Reactivate a client by ID                                |
| `GET`    | `/clients/:id/users`         | Assigned users + ADMIN | List all users assigned to a client                      |
| `POST`   | `/clients/:id/users`         | OWNER + ADMIN          | Assign a user to a client with a permission level        |
| `DELETE` | `/clients/:id/users/:userId` | OWNER + ADMIN          | Remove a user from a client                              |
