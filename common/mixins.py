"""
Reusable DRF view mixins.
"""


class SuccessEnvelopeMixin:
    """
    Wraps single-object responses (retrieve/create/update) in the
    platform's standard envelope (see common.utilities.response.APIResponse):

        {"success": true, "message": "", "data": {...}}

    Paginated list responses are left in DRF's own shape
    (`{"count", "next", "previous", "results"}`) — that's already a
    widely-recognized, consistent structure in its own right, and
    double-wrapping it would make pagination awkward for every frontend
    consumer for no real benefit. Error responses are untouched too —
    common.exceptions.handlers.custom_exception_handler already gives
    them their own consistent `{"success": false, ...}` shape.

    Apply to any ViewSet/APIView that should honor the project-wide
    response convention:

        class ProductViewSet(SuccessEnvelopeMixin, viewsets.ModelViewSet):
            ...
    """

    def finalize_response(self, request, response, *args, **kwargs):
        is_success = response.status_code < 400
        is_plain_object = isinstance(response.data, dict) and "results" not in response.data
        if is_success and is_plain_object:
            response.data = {"success": True, "message": "", "data": response.data}
        return super().finalize_response(request, response, *args, **kwargs)
