"""
Standard pagination for list endpoints.

Set as REST_FRAMEWORK["DEFAULT_PAGINATION_CLASS"] so every future list
endpoint paginates the same way unless it deliberately opts out.
"""

from rest_framework.pagination import PageNumberPagination


class StandardResultsSetPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100
