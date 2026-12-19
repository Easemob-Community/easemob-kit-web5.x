// 位置常量与默认示例位置。目录定义见 generated/catalog.ts（Location 使用 GCJ-02 坐标）。

import type { Location } from './generated/catalog'

/** 示例位置页返回的固定位置（标注为“示例位置”，不是真实地图选点）。 */
export const EXAMPLE_LOCATION: Location = {
  latitude: 39.9042,
  longitude: 116.4074,
  name: '示例位置',
  address: '北京市东城区',
}

/** 位置消息扩展字段中约定的坐标系。 */
export const LOCATION_COORD_TYPE = 'gcj02'
