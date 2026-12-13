using UnityEngine;
using UnityEngine.EventSystems;

namespace CrownOfDynasties.Map
{
    // Lets the player look around the city: drag to pan, pinch (or the mouse wheel in the Editor) to
    // zoom. The content always covers the viewport, so no empty edge ever shows. A drag that starts on
    // a building label pans instead of opening it, because the EventSystem cancels the click once the
    // finger moves past the drag threshold.
    public class CityPanZoom : MonoBehaviour, IBeginDragHandler, IDragHandler, IEndDragHandler, IScrollHandler
    {
        public float MinZoom = 1f;
        public float MaxZoom = 2.2f;
        public float StartZoom = 1.35f;
        public Vector2 StartFocus = new Vector2(0.5f, 0.55f); // normalised point of the art to centre on

        // Called when the zoom changes, so labels can stay a readable size.
        public System.Action<float> ZoomChanged;

        public float Zoom { get; private set; } = 1f;

        private RectTransform content;
        private RectTransform viewport;
        private Vector2 velocity;
        private bool dragging;
        private float lastPinch;

        public void Init(RectTransform contentRect, RectTransform viewportRect)
        {
            content = contentRect;
            viewport = viewportRect;
            content.pivot = new Vector2(0.5f, 0.5f);
            SetZoom(StartZoom, Vector2.zero);
            FocusOn(StartFocus);
        }

        // Centres the given normalised point of the content (0..1) on screen.
        public void FocusOn(Vector2 normalised)
        {
            if (content == null) return;
            var size = viewport.rect.size;
            content.anchoredPosition = -(normalised - new Vector2(0.5f, 0.5f)) * size * Zoom;
            Clamp();
        }

        public void OnBeginDrag(PointerEventData e)
        {
            if (Input.touchCount >= 2) return;
            dragging = true;
            velocity = Vector2.zero;
        }

        public void OnDrag(PointerEventData e)
        {
            if (!dragging || content == null || Input.touchCount >= 2) return;
            Vector2 delta = e.delta / CanvasScale();
            content.anchoredPosition += delta;
            velocity = delta / Mathf.Max(Time.unscaledDeltaTime, 0.001f);
            Clamp();
        }

        public void OnEndDrag(PointerEventData e) => dragging = false;

        public void OnScroll(PointerEventData e)
        {
            if (content == null) return;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(viewport, e.position, e.pressEventCamera, out var local);
            SetZoom(Zoom * (1f + e.scrollDelta.y * 0.08f), local);
        }

        private void Update()
        {
            if (content == null) return;
            HandlePinch();
            // A little glide after letting go.
            if (!dragging && velocity.sqrMagnitude > 1f)
            {
                content.anchoredPosition += velocity * Time.unscaledDeltaTime;
                velocity = Vector2.Lerp(velocity, Vector2.zero, Time.unscaledDeltaTime * 6f);
                Clamp();
            }
        }

        private void HandlePinch()
        {
            if (Input.touchCount != 2) { lastPinch = 0f; return; }
            var a = Input.GetTouch(0);
            var b = Input.GetTouch(1);
            float dist = Vector2.Distance(a.position, b.position);
            if (lastPinch > 0f && dist > 0f)
            {
                RectTransformUtility.ScreenPointToLocalPointInRectangle(viewport, (a.position + b.position) * 0.5f, null, out var local);
                SetZoom(Zoom * dist / lastPinch, local);
            }
            lastPinch = dist;
            velocity = Vector2.zero;
            dragging = false;
        }

        // Zooms about a point in viewport space so the spot under the fingers stays put.
        private void SetZoom(float zoom, Vector2 aroundViewportPoint)
        {
            zoom = Mathf.Clamp(zoom, MinZoom, MaxZoom);
            float ratio = zoom / Zoom;
            Vector2 pos = content.anchoredPosition;
            content.anchoredPosition = aroundViewportPoint + (pos - aroundViewportPoint) * ratio;
            Zoom = zoom;
            content.localScale = new Vector3(zoom, zoom, 1f);
            Clamp();
            ZoomChanged?.Invoke(zoom);
        }

        private void Clamp()
        {
            var size = viewport.rect.size;
            Vector2 slack = (size * Zoom - size) * 0.5f;
            var p = content.anchoredPosition;
            p.x = Mathf.Clamp(p.x, -slack.x, slack.x);
            p.y = Mathf.Clamp(p.y, -slack.y, slack.y);
            if (p.x != content.anchoredPosition.x) velocity.x = 0f;
            if (p.y != content.anchoredPosition.y) velocity.y = 0f;
            content.anchoredPosition = p;
        }

        private float CanvasScale()
        {
            var canvas = GetComponentInParent<Canvas>();
            return canvas != null ? canvas.rootCanvas.scaleFactor : 1f;
        }
    }
}
