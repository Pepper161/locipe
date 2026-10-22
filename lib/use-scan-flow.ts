'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import toast from 'react-hot-toast'
import { addRecentScan } from '@/lib/storage/history'
import type { SupportedLocale } from '@/lib/types'

export type ScanProgressStep =
  | 'uploading'
  | 'identifying'
  | 'receivingResult'
  | 'searching'

type IdentifyGemini = {
  ingredientName?: string
  ingredientNameJa?: string
  alternatives?: string[]
  description?: string
  descriptionJa?: string
  descriptionEn?: string
  confidence?: number
}

type IdentifyResponse = {
  ingredient?: { name?: string }
  ingredientName?: string
  gemini?: IdentifyGemini
  recipes?: unknown[]
  ingredientId?: number
  generationPending?: boolean
  generationRequestId?: number
}

type ApiErrorPayload = {
  ok?: boolean
  error?: { message?: string; requestId?: string }
}

type ScanApiError = {
  message: string
  requestId?: string
  status?: number
}

export function useScanFlow() {
  const router = useRouter()
  const locale = useLocale() as SupportedLocale
  const isJapaneseLocale = locale === 'ja'
  const tHome = useTranslations('home')
  const tCommon = useTranslations('common')
  const [isLoading, setIsLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [targetProgress, setTargetProgress] = useState(0)
  const [currentStep, setCurrentStep] = useState<ScanProgressStep>('uploading')
  const [isWaitingForIdentifyResponse, setIsWaitingForIdentifyResponse] =
    useState(false)
  const [showIdentifyDelayHint, setShowIdentifyDelayHint] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{
    latitude: number
    longitude: number
  } | null>(null)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [isResolvingLocationLabel, setIsResolvingLocationLabel] =
    useState(false)
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const currentProgressRef = useRef(0)
  const [apiError, setApiError] = useState<ScanApiError | null>(null)

  useEffect(() => {
    if (isLoading) {
      progressIntervalRef.current = setInterval(() => {
        setUploadProgress((current) => {
          if (current < targetProgress) {
            const increment = Math.random() * 2 + 0.5
            const newProgress = Math.min(current + increment, targetProgress)
            currentProgressRef.current = newProgress
            return newProgress
          }

          currentProgressRef.current = current
          return current
        })
      }, 100)
    } else {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
        progressIntervalRef.current = null
      }
      currentProgressRef.current = 0
    }

    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
      }
    }
  }, [isLoading, targetProgress])

  useEffect(() => {
    if (!isWaitingForIdentifyResponse) return

    const timeoutId = window.setTimeout(() => {
      setShowIdentifyDelayHint(true)
    }, 4000)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isWaitingForIdentifyResponse])

  useEffect(() => {
    if (!isWaitingForIdentifyResponse) return

    const intervalId = window.setInterval(() => {
      setTargetProgress((current) => Math.min(Math.max(current, 66) + 1, 75))
    }, 900)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [isWaitingForIdentifyResponse])

  const waitForProgress = (target: number) => {
    return new Promise<void>((resolve) => {
      const checkProgress = () => {
        if (currentProgressRef.current >= target - 1) {
          resolve()
          return
        }

        setTimeout(checkProgress, 100)
      }

      checkProgress()
    })
  }

  const handleImageSelect = async (file: File, hints?: string) => {
    setIsLoading(true)
    setUploadProgress(0)
    setCurrentStep('uploading')
    setIsWaitingForIdentifyResponse(false)
    setShowIdentifyDelayHint(false)

    try {
      setTargetProgress(15)
      await new Promise((resolve) => setTimeout(resolve, 300))

      const formData = new FormData()
      formData.append('image', file)
      if (hints) {
        formData.append('hints', hints)
      }
      if (location) {
        formData.append('latitude', String(location.latitude))
        formData.append('longitude', String(location.longitude))
      }

      setTargetProgress(30)
      await waitForProgress(30)

      setCurrentStep('identifying')
      setTargetProgress(40)

      const apiPromise = fetch('/api/identify-ingredient', {
        method: 'POST',
        body: formData,
      })

      const progressPromise = (async () => {
        await new Promise((resolve) => setTimeout(resolve, 250))
        setTargetProgress(48)
        await new Promise((resolve) => setTimeout(resolve, 250))
        setTargetProgress(54)
        await new Promise((resolve) => setTimeout(resolve, 250))
        setTargetProgress(60)
        await new Promise((resolve) => setTimeout(resolve, 250))
        setTargetProgress(66)
      })()

      await progressPromise
      setCurrentStep('receivingResult')
      setIsWaitingForIdentifyResponse(true)

      const response = await apiPromise
      setIsWaitingForIdentifyResponse(false)

      let data: (IdentifyResponse & ApiErrorPayload) | null = null
      try {
        data = (await response.json()) as IdentifyResponse
      } catch {
        data = null
      }

      if (
        !response.ok &&
        !(Array.isArray(data?.recipes) && data.recipes.length > 0)
      ) {
        const message = data?.error?.message ?? tHome('toasts.identifyFailed')
        const requestId = data?.error?.requestId
        setApiError({ message, requestId, status: response.status })
        toast.error(requestId ? `${message} (ID: ${requestId})` : message)
        return
      }
      setApiError(null)

      setTargetProgress(70)
      await waitForProgress(70)

      setCurrentStep('searching')
      setTargetProgress(80)

      const fallbackIngredient = tCommon('ingredientFallback')
      const matchedIngredient =
        data?.ingredient?.name ??
        data?.ingredientName ??
        data?.gemini?.ingredientName ??
        data?.gemini?.alternatives?.[0] ??
        (Array.isArray(data?.recipes) && data.recipes.length > 0
          ? fallbackIngredient
          : undefined)

      if (!matchedIngredient) {
        toast.error(tHome('toasts.missingResult'))
        return
      }

      const geminiJaName = data?.gemini?.ingredientNameJa
      const geminiEnName = data?.gemini?.ingredientName ?? matchedIngredient
      const displayName = isJapaneseLocale
        ? geminiJaName ?? data?.ingredient?.name ?? matchedIngredient
        : data?.ingredient?.name ??
          geminiEnName ??
          geminiJaName ??
          matchedIngredient
      const geminiDescription = data?.gemini?.description
      const geminiDescriptionJa = data?.gemini?.descriptionJa
      const geminiDescriptionEn = data?.gemini?.descriptionEn
      const geminiConfidence =
        typeof data?.gemini?.confidence === 'number'
          ? data.gemini.confidence
          : undefined

      await new Promise((resolve) => setTimeout(resolve, 300))
      setTargetProgress(90)
      await waitForProgress(90)

      toast.success(tHome('toasts.identified', { name: displayName }))

      const recipes = data?.recipes ?? []
      if (recipes.length === 0) {
        toast(tHome('toasts.noRecipes'))
      }

      const searchParams = new URLSearchParams()
      if (matchedIngredient) {
        searchParams.set('ingredient', matchedIngredient)
      }
      if (geminiJaName) {
        searchParams.set('ingredientJa', geminiJaName)
      }
      if (geminiDescription) {
        searchParams.set('description', geminiDescription)
      }
      if (geminiDescriptionJa) {
        searchParams.set('descriptionJa', geminiDescriptionJa)
      }
      if (geminiDescriptionEn) {
        searchParams.set('descriptionEn', geminiDescriptionEn)
      }
      if (typeof geminiConfidence === 'number') {
        searchParams.set('confidence', geminiConfidence.toString())
      }
      if (typeof data?.ingredientId === 'number') {
        searchParams.set('ingredientId', data.ingredientId.toString())
      }
      if (typeof data?.generationRequestId === 'number') {
        searchParams.set(
          'generationRequestId',
          data.generationRequestId.toString()
        )
      }
      if (typeof data?.generationPending === 'boolean') {
        searchParams.set('generationPending', data.generationPending ? '1' : '0')
      }
      if (hints) {
        searchParams.set('hints', hints)
      }

      const alternatives = data?.gemini?.alternatives ?? []
      const candidates = [matchedIngredient, ...alternatives].filter(Boolean)
      if (candidates.length > 0) {
        searchParams.set('candidates', candidates.join(','))
      }

      setTargetProgress(100)
      await waitForProgress(100)
      await new Promise((resolve) => setTimeout(resolve, 300))

      const targetPath = searchParams.toString()
        ? `/results?${searchParams.toString()}`
        : '/results'

      addRecentScan({
        locale,
        ingredientName: geminiEnName ?? matchedIngredient,
        ingredientJa: geminiJaName ?? null,
        ingredientId:
          typeof data?.ingredientId === 'number' ? data.ingredientId : null,
        generationRequestId:
          typeof data?.generationRequestId === 'number'
            ? data.generationRequestId
            : null,
        generationPending:
          typeof data?.generationPending === 'boolean'
            ? data.generationPending
            : null,
        confidence:
          typeof geminiConfidence === 'number' ? geminiConfidence : null,
        hints: hints ?? null,
        source: file.name === 'capture.jpg' ? 'camera' : 'upload',
      })

      router.push(targetPath)
    } catch (error) {
      console.error('Error:', error)
      setIsWaitingForIdentifyResponse(false)
      const message = tHome('toasts.genericError')
      setApiError({ message })
      toast.error(message)
    } finally {
      setIsLoading(false)
      setUploadProgress(0)
      setTargetProgress(0)
      setIsWaitingForIdentifyResponse(false)
      setShowIdentifyDelayHint(false)
    }
  }

  const resolveLocationLabel = async (latitude: number, longitude: number) => {
    try {
      setIsResolvingLocationLabel(true)
      const params = new URLSearchParams({
        lat: String(latitude),
        lng: String(longitude),
      })
      const response = await fetch(`/api/reverse-geocode?${params.toString()}`)
      if (!response.ok) {
        throw new Error(tHome('toasts.reverseGeocodeFailed'))
      }
      const data = await response.json()
      setLocationLabel(data?.displayName ?? null)
    } catch (error) {
      console.error('reverse geocode error', error)
      setLocationLabel(null)
      toast.error(tHome('toasts.reverseGeocodeFailed'))
    } finally {
      setIsResolvingLocationLabel(false)
    }
  }

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.error(tHome('toasts.locationUnsupported'))
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationLabel(null)
        setLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        })
        resolveLocationLabel(pos.coords.latitude, pos.coords.longitude)
        toast.success(tHome('toasts.locationEnabled'))
        setIsLocating(false)
      },
      () => {
        toast.error(tHome('toasts.locationFailed'))
        setIsLocating(false)
      }
    )
  }

  return {
    apiError,
    currentStep,
    handleImageSelect,
    handleUseLocation,
    isLoading,
    isLocating,
    isResolvingLocationLabel,
    isWaitingForIdentifyResponse,
    location,
    locationLabel,
    // Derived so the values reset as soon as the flow ends, without an effect.
    showIdentifyDelayHint: isWaitingForIdentifyResponse && showIdentifyDelayHint,
    uploadProgress: isLoading ? uploadProgress : 0,
  }
}
