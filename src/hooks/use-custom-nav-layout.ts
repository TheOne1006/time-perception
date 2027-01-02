import { useCallback, useState } from 'react'
import { useDidShow, useReady } from '@tarojs/taro'
import {
  measureCustomNavLayout,
  type CustomNavLayout,
} from '@/lib/custom-nav-layout'

function isSameNavLayout(a: CustomNavLayout, b: CustomNavLayout) {
  return (
    a.paddingTop === b.paddingTop &&
    a.paddingLeft === b.paddingLeft &&
    a.paddingRight === b.paddingRight &&
    a.source === b.source
  )
}

export const useCustomNavLayout = () => {
  const [layout, setLayout] = useState<CustomNavLayout>(measureCustomNavLayout)

  const refresh = useCallback(() => {
    const next = measureCustomNavLayout()
    setLayout(current => (isSameNavLayout(current, next) ? current : next))
  }, [])

  useReady(refresh)
  useDidShow(refresh)

  return layout
}
