import type { Ref } from "vue"
import { NavigationControl, type IControl, type Map } from "maplibre-gl"
import { MAP_CONTROL_POSITION } from "@/utils/constants"
import { addCenterControl, add3DControl } from "@/utils/mapControls"

const removeElementByClass = (className: string) => {
  document.getElementsByClassName(className)[0]?.remove()
}

/** Navigation, recentre and 2D/3D controls, added once per map. */
export const useMapControls = (use3D: Ref<boolean>, toggle3D: () => void) => {
  const navControl = new NavigationControl({
    visualizePitch: true,
    visualizeRoll: false,
    showZoom: true,
    showCompass: true
  })
  const centerControl: IControl = {
    onAdd: (map: Map) => addCenterControl(map),
    onRemove: () => removeElementByClass("maplibregl-ctrl-center-container")
  }
  const control3D: IControl = {
    onAdd: () => add3DControl(use3D, toggle3D),
    onRemove: () => removeElementByClass("maplibregl-ctrl-3d-container")
  }

  const mapsWithControls = new WeakSet<Map>()

  const setupControls = (map: Map) => {
    if (mapsWithControls.has(map)) return
    map.addControl(control3D, MAP_CONTROL_POSITION)
    map.addControl(navControl, MAP_CONTROL_POSITION)
    map.addControl(centerControl, MAP_CONTROL_POSITION)
    mapsWithControls.add(map)
  }

  const removeControls = (map: Map) => {
    if (!mapsWithControls.has(map)) return
    try {
      map.removeControl(navControl)
      map.removeControl(centerControl)
      map.removeControl(control3D)
      mapsWithControls.delete(map)
    } catch {
      // Control may not be added yet
    }
  }

  return { setupControls, removeControls }
}
