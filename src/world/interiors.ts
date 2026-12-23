// 所有室內。旅人進門時才建立
import type { Project } from '../data'
import type { Kind } from './landmarks'
import type { RoomId } from './types'
import type { Room } from './rooms/stage'
import { about } from './rooms/about'
import { bellpavilion } from './rooms/bellpavilion'
import { blog } from './rooms/blog'
import { clocktower } from './rooms/clocktower'
import { greenhouse } from './rooms/greenhouse'
import { home } from './rooms/home'
import { raise, type HouseType } from './rooms/house'
import { project } from './rooms/project'
import { stonetower } from './rooms/stonetower'
import { teahouse } from './rooms/teahouse'
import { treehouse } from './rooms/treehouse'
import { warehouse } from './rooms/warehouse'
import { workshop } from './rooms/workshop'

export type { Room }

const build: Record<RoomId, () => Room> = { home, about, project, blog }
export const createRoom = (id: RoomId): Room => build[id]()

const types: Record<Kind, HouseType> = { teahouse, treehouse, greenhouse, clocktower, warehouse, bellpavilion, workshop, stonetower }
/** 專案的房子。tone 是外觀的配色編號，沒給就由 slug 推算 */
export const createHouse = (project: Project, kind: Kind, tone?: number): Room => raise(project, types[kind], tone)
