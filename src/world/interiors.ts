// 四棟房子的室內。旅人進門時才建立
import type { RoomId } from './types'
import type { Room } from './rooms/stage'
import { about } from './rooms/about'
import { blog } from './rooms/blog'
import { home } from './rooms/home'
import { project } from './rooms/project'

export type { Room }

const build: Record<RoomId, () => Room> = { home, about, project, blog }
export const createRoom = (id: RoomId): Room => build[id]()
