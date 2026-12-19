// 浏览器原生文件选择器：供 Web 端图片（image/*）、视频（video/*）和文件（任意类型）选择使用。
// 选中文件后生成 blob URL 并通过 registerLocalFile 缓存原始 File，供 data-layer 传给 easemob-websdk 上传。

import {
  EmCancelError,
  registerLocalFile,
  type FilePickOutput,
  type MediaFile,
  type MediaPickImageInput,
  type MediaPickImageOutput,
  type MediaPickVideoOutput,
} from '@emkit/core'

/** 将浏览器 File 对象转为 catalog MediaFile，并登记原始 File 供 SDK 上传 */
function fileToMediaFile(file: File): MediaFile {
  const localPath =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : file.name
  registerLocalFile(localPath, file)
  return {
    localPath,
    fileName: file.name,
    mimeType: file.type || undefined,
    sizeBytes: file.size,
  }
}

/** 弹出浏览器原生文件选择框，按 accept 限制可选文件类型；用户取消时抛出 EmCancelError */
function openFileDialog(options: { accept: string; multiple: boolean; maxCount: number }): Promise<MediaFile[]> {
  return new Promise<MediaFile[]>((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new EmCancelError('browser document unavailable'))
      return
    }
    const input = document.createElement('input')
    input.type = 'file'
    if (options.accept) input.accept = options.accept
    input.multiple = options.multiple
    input.style.display = 'none'
    document.body.appendChild(input)

    let settled = false
    const cleanup = () => {
      window.removeEventListener('focus', onWindowFocus)
      input.remove()
    }
    const finishOk = (files: MediaFile[]) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(files)
    }
    const finishCancel = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new EmCancelError('file selection cancelled'))
    }

    // 现代浏览器原生 cancel 事件
    input.addEventListener('cancel', finishCancel)

    // 兼容未触发 cancel 事件的浏览器：窗口恢复焦点后短暂等待 change，若无文件则视为取消
    const onWindowFocus = () => {
      window.setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finishCancel()
        }
      }, 300)
    }
    window.addEventListener('focus', onWindowFocus)

    input.addEventListener('change', () => {
      const list = Array.from(input.files ?? [])
      if (list.length === 0) {
        finishCancel()
        return
      }
      const limited = list.slice(0, Math.max(1, options.maxCount))
      finishOk(limited.map(fileToMediaFile))
    })

    input.click()
  })
}

/** 选择图片（仅允许 image/* 类型，支持多选） */
export async function pickBrowserImages(input: MediaPickImageInput): Promise<MediaPickImageOutput> {
  const maxCount = input?.maxCount ?? 9
  const files = await openFileDialog({
    accept: 'image/*',
    multiple: maxCount > 1,
    maxCount,
  })
  return { files }
}

/** 选择视频（仅允许 video/* 类型，单选） */
export async function pickBrowserVideo(): Promise<MediaPickVideoOutput> {
  const files = await openFileDialog({
    accept: 'video/*',
    multiple: false,
    maxCount: 1,
  })
  return { file: files[0] }
}

/** 选择任意类型文件（不限制类型） */
export async function pickBrowserFile(): Promise<FilePickOutput> {
  const files = await openFileDialog({
    accept: '',
    multiple: false,
    maxCount: 1,
  })
  return { file: files[0] }
}
